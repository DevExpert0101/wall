import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeFunctionData, erc20Abi, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { STABLECOINS } from "@/lib/constants";
import { encryptKey, sweepDeposit } from "@/lib/payment/deposits";

const depositKey = `0x${"1".padStart(64, "0")}` as Hex;
const gasKey = `0x${"2".padStart(64, "0")}` as Hex;
const feeHash = `0x${"a".repeat(64)}` as Hex;
const sweepHash = `0x${"b".repeat(64)}` as Hex;
const treasury = "0x0000000000000000000000000000000000000003";
const price = 10n ** 18n;
const fee = price / 100n;
let tokenBalance = price;
let deposit: Record<string, unknown>;

const sendTransaction = vi.fn<(tx: { data: Hex }) => Promise<Hex>>();
const waitForTransactionReceipt = vi.fn();

vi.mock("@/lib/payment/onchain", () => ({
  checkedPaymentClient: async () => ({
    waitForTransactionReceipt,
    readContract: async ({ address }: { address: string }) =>
      address === STABLECOINS["bsc-testnet"].USDT ? tokenBalance : 0n,
    getGasPrice: async () => 1n,
    estimateGas: async () => 50_000n,
    getBalance: async () => price,
  }),
}));

vi.mock("viem", async (importOriginal) => ({
  ...(await importOriginal<typeof import("viem")>()),
  createWalletClient: () => ({ sendTransaction }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createServiceSupabase: () => ({
    rpc: async () => {
      deposit.status = "sweeping";
      return { data: true, error: null };
    },
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: { ...deposit }, error: null }) }),
      }),
      update: (patch: Record<string, unknown>) => ({
        eq: () => ({
          eq: async () => {
            Object.assign(deposit, patch);
            return { error: null };
          },
        }),
      }),
    }),
  }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("DEPOSIT_KEY_SECRET", "test-encryption-secret-32-characters-minimum");
  vi.stubEnv("PAYMENT_GAS_PRIVATE_KEY", gasKey);
  vi.stubEnv("PAYMENT_TREASURY_ADDRESS", treasury);
  vi.stubEnv("PAYMENT_SWEEP_FEE", "0.01");
  tokenBalance = price;
  deposit = {
    address: privateKeyToAccount(depositKey).address.toLowerCase(),
    network: "bsc-testnet",
    encrypted_key: encryptKey(depositKey),
    gas_tx: null,
    fee_tx: null,
    sweep_tx: null,
  };
});

afterEach(() => vi.unstubAllEnvs());

describe("deposit settlement recovery", () => {
  it("reconciles an already-paid fee before retrying the treasury transfer", async () => {
    sendTransaction.mockResolvedValueOnce(feeHash).mockRejectedValueOnce(new Error("RPC unavailable"))
      .mockResolvedValueOnce(sweepHash);
    waitForTransactionReceipt.mockImplementation(async ({ hash }: { hash: Hex }) => {
      expect(Object.values(deposit)).toContain(hash);
      tokenBalance = hash === feeHash ? price - fee : 0n;
      return { status: "success", transactionHash: hash };
    });

    await expect(sweepDeposit("checkout")).resolves.toBe("failed");
    expect(deposit.fee_tx).toBe(feeHash);
    expect(deposit.fee_atomic).toBe(fee.toString());
    await expect(sweepDeposit("checkout")).resolves.toBe("swept");

    const transfers = sendTransaction.mock.calls.map(([tx]) => decodeFunctionData({ abi: erc20Abi, data: tx.data }).args);
    expect(transfers).toEqual([
      [privateKeyToAccount(gasKey).address, fee],
      [treasury, price - fee],
      [treasury, price - fee],
    ]);
    expect(deposit).toMatchObject({ status: "swept", fee_tx: feeHash, fee_atomic: fee.toString(), sweep_tx: sweepHash });
    expect(deposit.encrypted_key).toBeTruthy();
  });

  it("keeps the key and reports a failure when a paid address is empty without a confirmed sweep", async () => {
    const retainedKey = deposit.encrypted_key;
    tokenBalance = 0n;
    await expect(sweepDeposit("checkout")).resolves.toBe("failed");
    expect(deposit.encrypted_key).toBe(retainedKey);
    expect(sendTransaction).not.toHaveBeenCalled();
  });
});
