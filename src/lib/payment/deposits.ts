import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import {
  createWalletClient,
  encodeFunctionData,
  erc20Abi,
  getAddress,
  http,
  maxUint256,
  parseAbi,
  parseUnits,
  type Hex,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { bsc, bscTestnet } from "viem/chains";
import { DEFAULT_RPC_URLS, STABLECOINS, type StablecoinSymbol } from "@/lib/constants";
import { getNetwork } from "@/lib/env";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { checkedPaymentClient } from "@/lib/payment/onchain";
import type { PaymentNetwork } from "@/lib/payment/types";
import { createServiceSupabase } from "@/lib/supabase/admin";

/*
 * Per-checkout deposit addresses.
 *
 *  checkout ─► fresh keypair (key encrypted at rest) ─► visitor pays 1.00 USDT/USDC
 *  payment proven ─► publish ─► sweep: gas wallet tops up BNB, deposit sends the
 *  token to the secret treasury.
 *  Keys stay encrypted so a transfer to an address already shared can be recovered.
 *
 * Secrets (server only, never NEXT_PUBLIC_):
 *  PAYMENT_TREASURY_ADDRESS  where swept money ends up
 *  PAYMENT_GAS_PRIVATE_KEY   a small wallet holding BNB for sweep gas
 *  DEPOSIT_KEY_SECRET        encrypts deposit keys while they exist
 */

// ——— the sweep fee and the self-refilling gas wallet (option A) ———

/** PancakeSwap V2 router and wrapped BNB, for swapping collected fees into gas. */
const PANCAKE = {
  bsc: { router: "0x10ED43C718714eb63d5aA57B78B54704E256024E", wbnb: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c" },
  "bsc-testnet": { router: "0xD99D1c33F9fC3444f8101754aBC46c52416550D1", wbnb: "0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd" },
} as const;

const ROUTER_ABI = parseAbi([
  "function getAmountsOut(uint amountIn, address[] path) view returns (uint[] amounts)",
  "function swapExactTokensForETH(uint amountIn, uint amountOutMin, address[] path, address to, uint deadline) returns (uint[] amounts)",
]);

/** Part of each payment kept for gas, in token units (default 0.01 of the token). */
export function sweepFeeAtomic(): bigint {
  const raw = (process.env.PAYMENT_SWEEP_FEE ?? "0.01").trim() || "0";
  const fee = parseUnits(raw, 18);
  // never more than a tenth of the price
  const maxFee = parseUnits("0.10", 18);
  return fee < BigInt(0) ? BigInt(0) : fee > maxFee ? maxFee : fee;
}

/** Below this BNB balance the gas wallet swaps its collected fees into BNB. */
function gasRefillBelow(): bigint {
  return parseUnits((process.env.PAYMENT_GAS_MIN_BNB ?? "0.01").trim() || "0.01", 18);
}

/**
 * Keep the gas wallet supplied: when its BNB is low, swap the USDT/USDC fees it
 * has collected into BNB on PancakeSwap (at most 3% below the quoted price).
 */
export async function refillGasIfLow(network: PaymentNetwork): Promise<"ok" | "swapped" | "nothing-to-swap"> {
  const account = gasAccount();
  const client = await checkedPaymentClient(network);
  const bnb = await client.getBalance({ address: account.address });
  if (bnb >= gasRefillBelow()) return "ok";
  const wallet = createWalletClient({ account, chain: chainOf(network), transport: rpc(network) });
  const { router, wbnb } = PANCAKE[network];
  const minSwap = parseUnits("0.05", 18);
  let swapped = false;
  for (const { token, balance } of await tokenBalances(client, network, account.address)) {
    if (balance < minSwap) continue;
    const address = STABLECOINS[network][token];
    const allowance = await client.readContract({
      address,
      abi: erc20Abi,
      functionName: "allowance",
      args: [account.address, getAddress(router)],
    });
    if (allowance < balance) {
      const approve = await wallet.writeContract({
        address,
        abi: erc20Abi,
        functionName: "approve",
        args: [getAddress(router), maxUint256],
      });
      await client.waitForTransactionReceipt({ hash: approve, timeout: 60_000 });
    }
    const path = [address, getAddress(wbnb)] as `0x${string}`[];
    const quote = await client.readContract({ address: getAddress(router), abi: ROUTER_ABI, functionName: "getAmountsOut", args: [balance, path] });
    const minOut = ((quote[1] ?? BigInt(0)) * BigInt(97)) / BigInt(100);
    const hash = await wallet.writeContract({
      address: getAddress(router),
      abi: ROUTER_ABI,
      functionName: "swapExactTokensForETH",
      args: [balance, minOut, path, account.address, BigInt(Math.floor(Date.now() / 1000) + 600)],
    });
    const receipt = await client.waitForTransactionReceipt({ hash, timeout: 60_000 });
    if (receipt.status === "success") swapped = true;
  }
  return swapped ? "swapped" : "nothing-to-swap";
}

// ——— encryption of deposit keys (AES-256-GCM) ———

function encryptionKey(): Buffer {
  const secret = process.env.DEPOSIT_KEY_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new AppError(ERROR_CODES.CONFIG, "DEPOSIT_KEY_SECRET is not configured (32+ characters).", 503);
  }
  return createHash("sha256").update(secret).digest();
}

export function encryptKey(privateKey: Hex): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const body = Buffer.concat([cipher.update(privateKey, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64")}.${tag.toString("base64")}.${body.toString("base64")}`;
}

export function decryptKey(sealed: string): Hex {
  const [version, iv, tag, body] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !body) throw new Error("Unknown deposit key format.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
  if (!/^0x[0-9a-f]{64}$/i.test(plain)) throw new Error("Deposit key did not decrypt.");
  return plain as Hex;
}

// ——— chain access ———

function chainOf(network: PaymentNetwork) {
  return network === "bsc" ? bsc : bscTestnet;
}

function rpc(network: PaymentNetwork) {
  return http(process.env.PAYMENT_RPC_URL || DEFAULT_RPC_URLS[network]);
}

function treasury(): `0x${string}` {
  const value = process.env.PAYMENT_TREASURY_ADDRESS?.trim();
  if (!value || !/^0x[0-9a-fA-F]{40}$/.test(value) || /^0x0{40}$/i.test(value)) {
    throw new AppError(ERROR_CODES.CONFIG, "PAYMENT_TREASURY_ADDRESS is not configured.", 503);
  }
  return getAddress(value);
}

function gasAccount() {
  const key = process.env.PAYMENT_GAS_PRIVATE_KEY?.trim();
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) {
    throw new AppError(ERROR_CODES.CONFIG, "PAYMENT_GAS_PRIVATE_KEY is not configured.", 503);
  }
  return privateKeyToAccount(key as Hex);
}

/** The gas wallet's address and BNB balance (for the admin and health checks). */
export async function gasWalletStatus(network: PaymentNetwork): Promise<{ address: string; bnb: number }> {
  const account = gasAccount();
  const wei = await (await checkedPaymentClient(network)).getBalance({ address: account.address });
  return { address: account.address, bnb: Number(wei) / 1e18 };
}

export async function livePaymentFunding(network: PaymentNetwork): Promise<boolean> {
  const client = await checkedPaymentClient(network, { timeout: 3_000, retryCount: 0 });
  const [block, balance] = await Promise.all([
    client.getBlock({ blockTag: "finalized" }),
    client.getBalance({ address: gasAccount().address }),
  ]);
  if (!block.hash || block.number == null) throw new Error("Missing finalized payment block.");
  return balance > 0n;
}

// ——— creating a deposit address ———

/** A fresh keypair for one checkout: its address, and its key sealed for storage. */
export function newDepositKey(): { address: `0x${string}`; sealed: string } {
  const privateKey = generatePrivateKey();
  const address = privateKeyToAccount(privateKey).address.toLowerCase() as `0x${string}`;
  return { address, sealed: encryptKey(privateKey) };
}

/** Store a checkout's deposit address (only the encrypted key). */
export async function saveDepositAddress(input: {
  intentId: string;
  network: PaymentNetwork;
  expiresAt: string;
  address: `0x${string}`;
  sealed: string;
}): Promise<void> {
  const address = input.address;
  const db = createServiceSupabase();
  const { error } = await db.from("payment_deposits").insert({
    payment_intent_id: input.intentId,
    address,
    network: input.network,
    encrypted_key: input.sealed,
    status: "awaiting",
    expires_at: input.expiresAt,
  });
  if (error) {
    throw new AppError(ERROR_CODES.UNAVAILABLE, "Could not prepare a payment address.", 503);
  }
}

/** The deposit has been paid (proven on-chain); it is now waiting to be swept. */
export async function markDepositPaid(intentId: string, depositTx: string | null, token: StablecoinSymbol, late = false) {
  const db = createServiceSupabase();
  const { error } = await db
    .from("payment_deposits")
    .update({ status: late ? "late" : "paid", deposit_tx: depositTx, token, paid_at: new Date().toISOString() })
    .eq("payment_intent_id", intentId)
    .in("status", ["awaiting", "expired"]);
  if (error) {
    throw new AppError(ERROR_CODES.UNAVAILABLE, "Could not record the payment yet. Keep your receipt and retry confirmation.", 503);
  }
}

type DepositRow = {
  payment_intent_id: string;
  address: string;
  network: PaymentNetwork;
  encrypted_key: string | null;
  gas_tx: Hex | null;
  sweep_tx: Hex | null;
  fee_tx: Hex | null;
};

async function tokenBalances(
  client: Awaited<ReturnType<typeof checkedPaymentClient>>,
  network: PaymentNetwork,
  address: `0x${string}`,
) {
  const tokens = STABLECOINS[network];
  const out: { token: StablecoinSymbol; balance: bigint }[] = [];
  for (const token of ["USDT", "USDC"] as StablecoinSymbol[]) {
    const balance = await client.readContract({
      address: tokens[token],
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [address],
    });
    out.push({ token, balance });
  }
  return out;
}

/**
 * Move the supported tokens at a deposit address to the treasury.
 * The gas wallet first sends just enough BNB for the token transfer(s).
 * Safe to call more than once: only one caller can claim a sweep.
 */
export async function sweepDeposit(intentId: string): Promise<"swept" | "nothing" | "busy" | "failed"> {
  const db = createServiceSupabase();
  const { data: claimed, error: claimError } = await db.rpc("claim_deposit_sweep", { p_intent_id: intentId });
  if (claimError) throw new AppError(ERROR_CODES.UNAVAILABLE, "Could not claim the deposit for settlement.", 503);
  if (!claimed) return "busy";
  async function recordSweep(patch: Record<string, unknown>) {
    const { error } = await db.from("payment_deposits").update(patch).eq("payment_intent_id", intentId).eq("status", "sweeping");
    if (error) throw new Error("Could not save deposit settlement progress.");
  }
  try {
    const { data, error } = await db.from("payment_deposits").select("*").eq("payment_intent_id", intentId).single();
    const row = data as DepositRow | null;
    if (error || !row?.encrypted_key) throw new Error("Could not load the claimed deposit key.");

    const network = row.network;
    const address = getAddress(row.address);
    const client = await checkedPaymentClient(network);
    async function settledHash(hash: Hex | null): Promise<Hex | null> {
      if (!hash) return null;
      let changed = false;
      const receipt = await client.waitForTransactionReceipt({
        hash,
        timeout: 12_000,
        onReplaced: ({ reason }) => { changed = reason !== "repriced"; },
      });
      return !changed && receipt.status === "success" ? receipt.transactionHash : null;
    }

    let gasTx = await settledHash(row.gas_tx);
    let feeTx = await settledHash(row.fee_tx);
    let lastSweep = await settledHash(row.sweep_tx);
    await recordSweep({
      gas_tx: gasTx,
      fee_tx: feeTx,
      sweep_tx: lastSweep,
      ...(feeTx ? {} : { fee_atomic: null }),
    });

    const balances = (await tokenBalances(client, network, address)).filter((b) => b.balance > BigInt(0));
    if (balances.length === 0) {
      if (!lastSweep) throw new Error("No funds or confirmed sweep found for the paid deposit.");
      await recordSweep({ status: "swept", swept_at: new Date().toISOString(), last_error: null });
      return "swept";
    }

    const deposit = privateKeyToAccount(decryptKey(row.encrypted_key));
    if (deposit.address !== address) throw new Error("The deposit key does not match the deposit address.");
    const to = treasury();
    const gasAddress = gasAccount().address;
    const gasPrice = await client.getGasPrice();
    // the first token pays the sweep fee to the gas wallet; the rest goes to the treasury
    const configuredFee = feeTx ? BigInt(0) : sweepFeeAtomic();
    let fee = configuredFee;
    const transfers: { token: StablecoinSymbol; data: Hex; isFee: boolean }[] = [];
    for (const b of balances) {
      const take = fee > BigInt(0) && b.balance > fee ? fee : BigInt(0);
      if (take > BigInt(0)) {
        transfers.push({
          token: b.token,
          isFee: true,
          data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [gasAddress, take] }),
        });
        fee = BigInt(0);
      }
      transfers.push({
        token: b.token,
        isFee: false,
        data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to, b.balance - take] }),
      });
    }
    const feeTaken = configuredFee - fee;
    const gasEach = await Promise.all(
      transfers.map((t) =>
        client.estimateGas({ account: deposit.address, to: STABLECOINS[network][t.token], data: t.data }),
      ),
    );
    const gasLimits = gasEach.map((g) => (g * BigInt(13)) / BigInt(10));
    const need = gasLimits.reduce((sum, g) => sum + g * gasPrice, BigInt(0));

    // top up just enough BNB for the sweep
    const have = await client.getBalance({ address: deposit.address });
    if (have < need) {
      const gas = gasAccount();
      const gasWallet = createWalletClient({ account: gas, chain: chainOf(network), transport: rpc(network) });
      gasTx = await gasWallet.sendTransaction({ to: deposit.address, value: need - have, gasPrice });
      await recordSweep({ gas_tx: gasTx });
      const topUp = await settledHash(gasTx);
      if (!topUp) throw new Error("Gas top-up failed.");
      gasTx = topUp;
    }

    const wallet = createWalletClient({ account: deposit, chain: chainOf(network), transport: rpc(network) });
    for (let i = 0; i < transfers.length; i += 1) {
      const t = transfers[i]!;
      const hash = await wallet.sendTransaction({
        to: STABLECOINS[network][t.token],
        data: t.data,
        gas: gasLimits[i],
        gasPrice,
      });
      await recordSweep(t.isFee ? { fee_tx: hash, fee_atomic: feeTaken.toString() } : { sweep_tx: hash });
      const settled = await settledHash(hash);
      if (!settled) throw new Error(`Sweep of ${t.token} failed.`);
      if (t.isFee) feeTx = settled;
      else lastSweep = settled;
    }

    await recordSweep({
      status: "swept",
      sweep_tx: lastSweep,
      gas_tx: gasTx,
      fee_tx: feeTx,
      swept_at: new Date().toISOString(),
      last_error: null,
    });
    return "swept";
  } catch (error) {
    await db
      .from("payment_deposits")
      .update({ status: "failed", last_error: error instanceof Error ? error.message.slice(0, 300) : "sweep failed" })
      .eq("payment_intent_id", intentId)
      .eq("status", "sweeping");
    return "failed";
  }
}

/**
 * Housekeeping, safe to run often (cron, and after checkouts):
 *  - paid / late / failed deposits are swept (retrying failures);
 *  - newly expired deposits are checked on-chain. An empty address is parked
 *    with its key intact so a late receipt can still be submitted for recovery.
 */
export async function maintainDeposits(limit = 10): Promise<{ swept: number; expired: number; failed: number }> {
  const db = createServiceSupabase();
  const network = getNetwork();
  const now = new Date().toISOString();
  const result = { swept: 0, expired: 0, failed: 0 };

  const { data: due, error: dueError } = await db
    .from("payment_deposits")
    .select("payment_intent_id")
    .eq("network", network)
    .not("encrypted_key", "is", null)
    .in("status", ["paid", "late", "failed", "sweeping"])
    .order("paid_at", { ascending: true })
    .limit(limit);
  if (dueError) throw new AppError(ERROR_CODES.UNAVAILABLE, "Could not load deposits awaiting settlement.", 503);
  for (const row of due ?? []) {
    const outcome = await sweepDeposit(row.payment_intent_id as string);
    if (outcome === "swept") result.swept += 1;
    if (outcome === "failed") result.failed += 1;
  }

  const { data: expired, error: expiryError } = await db
    .from("payment_deposits")
    .select("payment_intent_id, address")
    .eq("network", network)
    .not("encrypted_key", "is", null)
    .eq("status", "awaiting")
    .lt("expires_at", now)
    .order("expires_at", { ascending: true })
    .limit(limit);
  if (expiryError) throw new AppError(ERROR_CODES.UNAVAILABLE, "Could not load expired deposits.", 503);
  for (const row of expired ?? []) {
    const client = await checkedPaymentClient(network);
    const balances = await tokenBalances(client, network, getAddress(row.address as string));
    const funded = balances.find((b) => b.balance > BigInt(0));
    if (!funded) {
      const { data: parked, error } = await db.from("payment_deposits")
        .update({ status: "expired" })
        .eq("payment_intent_id", row.payment_intent_id)
        .eq("status", "awaiting")
        .select("payment_intent_id")
        .maybeSingle();
      if (error) throw new AppError(ERROR_CODES.UNAVAILABLE, "Could not record the expired deposit.", 503);
      if (parked) result.expired += 1;
    } else {
      await markDepositPaid(row.payment_intent_id as string, null, funded.token, true);
      const outcome = await sweepDeposit(row.payment_intent_id as string);
      if (outcome === "swept") result.swept += 1;
      if (outcome === "failed") result.failed += 1;
    }
  }
  await refillGasIfLow(network).catch(() => undefined);
  return result;
}
