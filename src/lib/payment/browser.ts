"use client";

import {
  createPublicClient,
  encodeFunctionData,
  erc20Abi,
  getAddress,
  http,
  numberToHex,
} from "viem";
import { bsc, bscTestnet } from "viem/chains";
import { CHAIN_IDS, DEFAULT_RPC_URLS, EXPLORER_URLS, PRICE_ONCHAIN_ATOMIC, PRICE_USDC, STABLECOINS, type StablecoinSymbol } from "@/lib/constants";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { usdcAtomicEquals } from "@/lib/payment/amount-parse";
import type { CheckoutRequest, PaymentNetwork } from "@/lib/payment/types";

type Eip1193 = {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
};

export function checkoutFromIntent(intent: {
  amount: string;
  recipient: string;
  network: PaymentNetwork;
}): CheckoutRequest {
  if (!usdcAtomicEquals(intent.amount)) {
    throw new Error("Price must be 1.00.");
  }
  // the recipient is this checkout's own deposit address, made by the server
  const recipient = getAddress(intent.recipient) as `0x${string}`;
  return { amount: PRICE_USDC, recipient, network: intent.network, chainId: CHAIN_IDS[intent.network] };
}

function walletProvider(): Eip1193 {
  const eth = (globalThis as { ethereum?: Eip1193 }).ethereum;
  if (!eth?.request) {
    throw new Error(
      "No wallet found. Open this page in your wallet's browser (MetaMask, Trust Wallet, Binance Web3 Wallet) or install a wallet extension.",
    );
  }
  return eth;
}

async function switchToChain(eth: Eip1193, network: PaymentNetwork): Promise<void> {
  const chain = network === "bsc" ? bsc : bscTestnet;
  const chainId = numberToHex(CHAIN_IDS[network]);
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (error) {
    const code = (error as { code?: number })?.code;
    if (code !== 4902 && code !== -32603) throw error;
    // Adding the network does not necessarily make it the active network.
    await eth.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId,
          chainName: chain.name,
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: [DEFAULT_RPC_URLS[network]],
          blockExplorerUrls: [EXPLORER_URLS[network]],
        },
      ],
    });
    if ((await eth.request({ method: "eth_chainId" })) !== chainId) {
      await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
    }
  }
}

function assertCheckoutTime(expiresAt: string) {
  const expiry = Date.parse(expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.now()) {
    throw new AppError(ERROR_CODES.INTENT_EXPIRED, "This checkout has expired. Start a new checkout before paying.");
  }
}

/**
 * Pay $1 from the visitor's own wallet on BNB Smart Chain: connect, switch
 * to BSC, use whichever of USDT or USDC holds at least 1.00, and send a plain
 * token transfer to the checkout address. Returns the transaction hash, which the
 * server verifies on-chain (a client "success" is never proof).
 */
export async function initiateWalletPayment(intent: {
  amount: string;
  recipient: string;
  network: PaymentNetwork;
  expiresAt: string;
}): Promise<{ id: string; token: StablecoinSymbol }> {
  const checkout = checkoutFromIntent(intent);
  assertCheckoutTime(intent.expiresAt);
  const eth = walletProvider();
  const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
  const from = accounts?.[0];
  if (!from) throw new Error("Wallet did not share an account.");
  await switchToChain(eth, checkout.network);

  const chain = checkout.network === "bsc" ? bsc : bscTestnet;
  const client = createPublicClient({ chain, transport: http(DEFAULT_RPC_URLS[checkout.network]) });
  const tokens = STABLECOINS[checkout.network];
  const order: StablecoinSymbol[] = ["USDT", "USDC"];
  let chosen: StablecoinSymbol | null = null;
  for (const symbol of order) {
    const balance = await client.readContract({
      address: tokens[symbol],
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [getAddress(from)],
    });
    if (balance >= PRICE_ONCHAIN_ATOMIC) {
      chosen = symbol;
      break;
    }
  }
  if (!chosen) {
    throw new Error("Insufficient balance: the wallet needs at least 1.00 USDT or USDC on BNB Smart Chain.");
  }

  const data = encodeFunctionData({
    abi: erc20Abi,
    functionName: "transfer",
    args: [checkout.recipient, PRICE_ONCHAIN_ATOMIC],
  });
  const activeChain = await eth.request({ method: "eth_chainId" });
  if (activeChain !== numberToHex(checkout.chainId)) {
    throw new AppError(ERROR_CODES.WRONG_NETWORK, "Switch your wallet to the requested BNB Smart Chain network and try again.");
  }
  assertCheckoutTime(intent.expiresAt);
  const hash = (await eth.request({
    method: "eth_sendTransaction",
    params: [{ from, to: tokens[chosen], data }],
  })) as string;
  if (typeof hash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(hash)) {
    throw new Error("Wallet did not return a transaction id.");
  }
  return { id: hash, token: chosen };
}

/** @deprecated the old name; kept so older imports keep working. */
export const initiateBasePayment = initiateWalletPayment;

export { PRICE_USDC };
