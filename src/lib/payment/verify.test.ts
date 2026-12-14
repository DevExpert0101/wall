import { describe, expect, it } from "vitest";
import { encodeEventTopics, toHex, type Hex } from "viem";
import { ERROR_CODES, AppError } from "@/lib/errors";
import { PRICE_ONCHAIN_ATOMIC, PRICE_USDC_ATOMIC, STABLECOINS } from "@/lib/constants";
import { parseUsdcAtomic, usdcAtomicEquals } from "@/lib/payment/amount-parse";
import { assertExactUsdcAmount } from "@/lib/payment/amount";
import { evaluatePaymentProof, normalizePaymentId } from "@/lib/payment/evaluate";
import {
  assertIntentFulfillable,
  bindMessageHash,
  type StoredIntent,
} from "@/lib/payment/fulfillment";
import {
  acceptedTokens,
  parseStablecoinTransfersToTreasury,
  summarizeTransfers,
} from "@/lib/payment/onchain";
import { verifyPaymentSchema } from "@/lib/validation";
import { mapPublishError } from "@/lib/data/rate-limit";
import type { OnchainPayment } from "@/lib/payment/types";

const USDT = STABLECOINS["bsc-testnet"].USDT as `0x${string}`;
const USDC = STABLECOINS["bsc-testnet"].USDC as `0x${string}`;
const FAKE_TOKEN = "0x4444444444444444444444444444444444444444" as const;
const TREASURY = "0x1111111111111111111111111111111111111111" as const;
const OTHER = "0x2222222222222222222222222222222222222222" as const;
const SENDER = "0x3333333333333333333333333333333333333333" as const;
const TX = `0x${"ab".repeat(32)}`;

function expectCode(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
    return;
  }
  throw new Error(`expected ${code}`);
}

function onchain(partial: Partial<OnchainPayment> = {}): OnchainPayment {
  return {
    found: true,
    pending: false,
    receiptFailed: false,
    chainId: 97,
    sender: SENDER,
    recipient: TREASURY,
    amountAtomic: PRICE_ONCHAIN_ATOMIC,
    minedAt: Math.floor(Date.now() / 1000),
    token: "USDT",
    ...partial,
  };
}

function intent(overrides: Partial<StoredIntent> = {}): StoredIntent {
  const text = "I was here.";
  return {
    id: "11111111-1111-1111-1111-111111111111",
    anonymous_user_id: "22222222-2222-2222-2222-222222222222",
    status: "created",
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    message_text: text,
    message_hash: bindMessageHash(text),
    amount: "1.00",
    currency: "USD",
    network: "bsc-testnet",
    recipient_wallet: TREASURY,
    ...overrides,
  };
}

describe("USDC amount", () => {
  it("parses 1.00 as exactly 1_000_000 atomic units", () => {
    expect(parseUsdcAtomic("1.00")).toBe(PRICE_USDC_ATOMIC);
    expect(parseUsdcAtomic("1")).toBe(PRICE_USDC_ATOMIC);
    expect(usdcAtomicEquals("1.0")).toBe(true);
  });

  it("rejects underpay, overpay, and malformed amounts", () => {
    expect(usdcAtomicEquals("0.999999")).toBe(false);
    expect(usdcAtomicEquals("1.000001")).toBe(false);
    expect(usdcAtomicEquals("2.00")).toBe(false);
    expect(parseUsdcAtomic("1.00.0")).toBeNull();
    expect(() => assertExactUsdcAmount(BigInt(999_999))).toThrow();
    expect(() => assertExactUsdcAmount(PRICE_USDC_ATOMIC)).not.toThrow();
  });
});

describe("client cannot prove payment", () => {
  it("rejects a payload with paymentSuccessful and no transaction hash", () => {
    const parsed = verifyPaymentSchema.safeParse({
      intentId: "11111111-1111-1111-1111-111111111111",
      paymentSuccessful: true,
    });
    expect(parsed.success).toBe(false);
  });

  it("ignores paymentSuccessful when a hash is present", () => {
    const parsed = verifyPaymentSchema.parse({
      intentId: "11111111-1111-1111-1111-111111111111",
      transactionHash: TX,
      paymentSuccessful: true,
    });
    expect(parsed).toEqual({
      intentId: "11111111-1111-1111-1111-111111111111",
      transactionHash: TX,
    });
    expect("paymentSuccessful" in parsed).toBe(false);
  });
});

describe("payment attack evaluation", () => {
  const base = {
    paymentId: TX,
    expectedAmount: "1.00",
    expectedRecipient: TREASURY,
    expectedNetwork: "bsc-testnet" as const,
  };

  it("does not publish while the chain is still pending (a client \"completed\" is never proof)", () => {
    expectCode(
      () =>
        evaluatePaymentProof({
          ...base,
          onchain: onchain({ found: false, pending: true, amountAtomic: null, sender: null, recipient: null }),
        }),
      ERROR_CODES.PAYMENT_PENDING,
    );
  });

  it("rejects a failed on-chain receipt", () => {
    expectCode(
      () =>
        evaluatePaymentProof({
          ...base,
          onchain: onchain({ receiptFailed: true, amountAtomic: null }),
        }),
      ERROR_CODES.PAYMENT_FAILED,
    );
  });

  it("rejects the wrong network", () => {
    expectCode(
      () =>
        evaluatePaymentProof({
          ...base,
          onchain: onchain({ chainId: 56 }), // BSC mainnet while expecting testnet
        }),
      ERROR_CODES.WRONG_NETWORK,
    );
  });

  it("rejects a payment to the wrong recipient", () => {
    expectCode(
      () =>
        evaluatePaymentProof({
          ...base,
          onchain: onchain({ recipient: OTHER }),
        }),
      ERROR_CODES.WRONG_RECIPIENT,
    );
  });

  it("rejects an underpayment, an overpayment, and a 6-decimal 1.00", () => {
    for (const amountAtomic of [
      PRICE_ONCHAIN_ATOMIC - BigInt(1),
      PRICE_ONCHAIN_ATOMIC + BigInt(1),
      PRICE_USDC_ATOMIC, // 1.00 in 6 decimals is 0.000000000001 on BSC
      BigInt(0),
    ]) {
      expectCode(
        () =>
          evaluatePaymentProof({
            ...base,
            onchain: onchain({ amountAtomic }),
          }),
        ERROR_CODES.WRONG_AMOUNT,
      );
    }
  });

  it("rejects a missing sender", () => {
    expectCode(
      () =>
        evaluatePaymentProof({
          ...base,
          onchain: onchain({ sender: null }),
        }),
      ERROR_CODES.PAYMENT_INCOMPLETE,
    );
  });

  // The SDK/chain sender-mismatch check is gone with the Base SDK; the proof is
  // chain-only now. Its replacement: 1.00 with no accepted token cannot pass.
  it("rejects an exact amount that is not an accepted stablecoin", () => {
    expectCode(
      () =>
        evaluatePaymentProof({
          ...base,
          intentCreatedAt: new Date(Date.now() - 5_000).toISOString(),
          onchain: onchain({ token: null }),
        }),
      ERROR_CODES.WRONG_AMOUNT,
    );
  });

  it("rejects a transaction mined before this checkout", () => {
    expectCode(
      () =>
        evaluatePaymentProof({
          ...base,
          intentCreatedAt: new Date().toISOString(),
          onchain: onchain({ minedAt: Math.floor(Date.now() / 1000) - 3600 }),
        }),
      ERROR_CODES.TX_ALREADY_USED,
    );
  });

  it("accepts only an exact 1.00 USDT or USDC transfer to the treasury on BSC testnet", () => {
    for (const token of ["USDT", "USDC"] as const) {
      const verified = evaluatePaymentProof({
        ...base,
        intentCreatedAt: new Date(Date.now() - 5_000).toISOString(),
        onchain: onchain({ token }),
      });
      expect(verified.status).toBe("completed");
      expect(verified.amount).toBe("1.00");
      expect(verified.recipient).toBe(TREASURY.toLowerCase());
      expect(verified.sender).toBe(SENDER.toLowerCase());
      expect(verified.network).toBe("bsc-testnet");
      expect(verified.token).toBe(token);
    }
  });
});

describe("duplicate submissions and expiration", () => {
  const actor = "22222222-2222-2222-2222-222222222222";

  it("accepts a fresh BSC intent recorded in USD", () => {
    expect(() => assertIntentFulfillable(intent(), actor)).not.toThrow();
  });

  it("rejects a second fulfill of the same intent", () => {
    expectCode(
      () => assertIntentFulfillable(intent({ status: "fulfilled" }), actor),
      ERROR_CODES.INTENT_FULFILLED,
    );
  });

  it("rejects an expired intent", () => {
    expectCode(
      () =>
        assertIntentFulfillable(
          intent({ expires_at: new Date(Date.now() - 1000).toISOString() }),
          actor,
        ),
      ERROR_CODES.INTENT_EXPIRED,
    );
  });

  it("rejects a replay mapped from the database unique constraint", () => {
    expect(mapPublishError("tx_already_used").code).toBe(ERROR_CODES.TX_ALREADY_USED);
  });

  it("rejects a tampered message that no longer matches the bound hash", () => {
    expectCode(
      () => assertIntentFulfillable(intent({ message_text: "changed after checkout" }), actor),
      ERROR_CODES.HASH_MISMATCH,
    );
  });

  it("rejects a different anonymous user", () => {
    expectCode(
      () => assertIntentFulfillable(intent(), "33333333-3333-3333-3333-333333333333"),
      ERROR_CODES.FORBIDDEN,
    );
  });
});

describe("on-chain transfer parsing", () => {
  const TOKENS = acceptedTokens("bsc-testnet");

  function transferLog(token: `0x${string}`, from: `0x${string}`, to: `0x${string}`, value: bigint) {
    const topics = encodeEventTopics({
      abi: [
        {
          type: "event",
          name: "Transfer",
          inputs: [
            { name: "from", type: "address", indexed: true },
            { name: "to", type: "address", indexed: true },
            { name: "value", type: "uint256", indexed: false },
          ],
        },
      ],
      eventName: "Transfer",
      args: { from, to },
    });
    return { address: token, topics: topics as Hex[], data: toHex(value, { size: 32 }) };
  }

  it("ignores transfers not to the treasury and non-stablecoin logs", () => {
    const logs = [
      transferLog(USDT, OTHER, OTHER, PRICE_ONCHAIN_ATOMIC),
      transferLog(FAKE_TOKEN, SENDER, TREASURY, PRICE_ONCHAIN_ATOMIC),
      // mainnet USDT is not accepted on testnet
      transferLog(STABLECOINS.bsc.USDT, SENDER, TREASURY, PRICE_ONCHAIN_ATOMIC),
    ];
    expect(parseStablecoinTransfersToTreasury(logs, TOKENS, TREASURY)).toHaveLength(0);
  });

  it("accepts an exact USDT or USDC transfer to the treasury", () => {
    for (const [address, symbol] of [
      [USDT, "USDT"],
      [USDC, "USDC"],
    ] as const) {
      const transfers = parseStablecoinTransfersToTreasury(
        [transferLog(address, SENDER, TREASURY, PRICE_ONCHAIN_ATOMIC)],
        TOKENS,
        TREASURY,
      );
      const summary = summarizeTransfers(transfers, TREASURY, 97, false);
      expect(summary.token).toBe(symbol);
      expect(summary.amountAtomic).toBe(PRICE_ONCHAIN_ATOMIC);
      expect(summary.sender).toBe(SENDER);
    }
  });

  it("never adds USDT and USDC together into one 1.00 payment", () => {
    const half = PRICE_ONCHAIN_ATOMIC / BigInt(2);
    const transfers = parseStablecoinTransfersToTreasury(
      [transferLog(USDT, SENDER, TREASURY, half), transferLog(USDC, SENDER, TREASURY, half)],
      TOKENS,
      TREASURY,
    );
    expect(transfers).toHaveLength(2);
    const summary = summarizeTransfers(transfers, TREASURY, 97, false);
    expect(summary.amountAtomic).toBe(half);
    expectCode(
      () =>
        evaluatePaymentProof({
          paymentId: TX,
          expectedAmount: "1.00",
          expectedRecipient: TREASURY,
          expectedNetwork: "bsc-testnet",
          intentCreatedAt: new Date(Date.now() - 5_000).toISOString(),
          onchain: { ...summary, minedAt: Math.floor(Date.now() / 1000) },
        }),
      ERROR_CODES.WRONG_AMOUNT,
    );
  });

  it("a transaction with no accepted transfer cannot pass as 1.00", () => {
    const summary = summarizeTransfers([], TREASURY, 97, false);
    expect(summary.token).toBeNull();
    expect(summary.amountAtomic).toBe(BigInt(0));
  });

  it("normalizes payment ids to lowercase hex", () => {
    expect(normalizePaymentId(TX.toUpperCase())).toBe(TX);
  });
});
