import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TransactionReceiptNotFoundError, type Hex } from "viem";
import { ERROR_CODES } from "@/lib/errors";
import { initiateWalletPayment } from "@/lib/payment/browser";
import { loadOnchainStablecoinPayment } from "@/lib/payment/onchain";

const getChainId = vi.fn();
const getTransactionReceipt = vi.fn();
const getBlock = vi.fn();
const readContract = vi.fn();
vi.mock("viem", async (importOriginal) => ({
  ...(await importOriginal<typeof import("viem")>()),
  createPublicClient: () => ({ getChainId, getTransactionReceipt, getBlock, readContract }),
}));

const address = "0x0000000000000000000000000000000000000001";
const hash = `0x${"a".repeat(64)}` as Hex;
const blockHash = `0x${"b".repeat(64)}` as Hex;
const otherBlock = `0x${"c".repeat(64)}` as Hex;
const network = "bsc-testnet" as const;
const load = () => loadOnchainStablecoinPayment({ paymentId: hash, network, treasury: address });
const checkout = () => ({ amount: "1.00", recipient: address, network, expiresAt: new Date(Date.now() + 60_000).toISOString() });

beforeEach(() => {
  vi.resetAllMocks();
  getChainId.mockResolvedValue(97);
  getTransactionReceipt.mockResolvedValue({ blockNumber: 40n, blockHash, status: "success", logs: [] });
  getBlock.mockImplementation(async ({ blockTag }: { blockTag?: string }) =>
    blockTag === "finalized" ? { number: 42n } : { hash: blockHash, timestamp: 100n },
  );
  readContract.mockResolvedValue(10n ** 18n);
});

afterEach(() => vi.unstubAllGlobals());

describe("BSC payment verification", () => {
  it("stops at the RPC chain ID when the endpoint points to the wrong network", async () => {
    getChainId.mockResolvedValue(56);
    await expect(load()).rejects.toMatchObject({ code: ERROR_CODES.UNAVAILABLE });
    expect(getTransactionReceipt).not.toHaveBeenCalled();
  });

  it("waits for a receipt and its canonical finalized block", async () => {
    getTransactionReceipt.mockRejectedValueOnce(new TransactionReceiptNotFoundError({ hash }));
    await expect(load()).resolves.toMatchObject({ pending: true });

    getBlock.mockResolvedValueOnce({ number: 39n });
    await expect(load()).resolves.toMatchObject({ pending: true });

    getBlock.mockResolvedValueOnce({ number: 42n }).mockResolvedValueOnce({ hash: otherBlock });
    await expect(load()).resolves.toMatchObject({ pending: true });

    await expect(load()).resolves.toMatchObject({ pending: false, chainId: 97, minedAt: 100 });
  });

  it("returns a retryable outage when the RPC cannot read the block", async () => {
    getBlock.mockRejectedValueOnce(new Error("network unavailable"));
    await expect(load()).rejects.toMatchObject({ code: ERROR_CODES.UNAVAILABLE, status: 503 });
  });
});

describe("wallet checkout", () => {
  it("selects a newly added network before requesting the payment", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce([address])
      .mockRejectedValueOnce({ code: 4902 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce("0x1")
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce("0x61")
      .mockResolvedValueOnce(hash);
    vi.stubGlobal("ethereum", { request });
    await expect(initiateWalletPayment(checkout())).resolves.toMatchObject({ id: hash, token: "USDT" });
    expect(request.mock.calls.map(([call]) => call.method)).toEqual([
      "eth_requestAccounts", "wallet_switchEthereumChain", "wallet_addEthereumChain",
      "eth_chainId", "wallet_switchEthereumChain", "eth_chainId", "eth_sendTransaction",
    ]);
  });

  it("does not request money from an expired checkout or an incorrectly selected network", async () => {
    const request = vi.fn().mockResolvedValueOnce([address]).mockResolvedValueOnce(null).mockResolvedValueOnce("0x1");
    vi.stubGlobal("ethereum", { request });
    await expect(initiateWalletPayment({ ...checkout(), expiresAt: new Date(0).toISOString() }))
      .rejects.toMatchObject({ code: ERROR_CODES.INTENT_EXPIRED });
    expect(request).not.toHaveBeenCalled();
    await expect(initiateWalletPayment(checkout())).rejects.toMatchObject({ code: ERROR_CODES.WRONG_NETWORK });
    expect(request).not.toHaveBeenCalledWith(expect.objectContaining({ method: "eth_sendTransaction" }));
  });
});
