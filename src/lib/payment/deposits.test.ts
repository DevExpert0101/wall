import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createServiceSupabase: () => ({}) }));

const SECRET = "a-test-secret-that-is-long-enough-123456";

describe("deposit keys", () => {
  beforeEach(() => {
    vi.stubEnv("DEPOSIT_KEY_SECRET", SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("makes a fresh address each time and seals its key so only the secret opens it", async () => {
    const { newDepositKey, decryptKey } = await import("@/lib/payment/deposits");
    const { privateKeyToAccount } = await import("viem/accounts");
    const a = newDepositKey();
    const b = newDepositKey();
    expect(a.address).not.toBe(b.address);
    expect(a.address).toMatch(/^0x[0-9a-f]{40}$/);
    // the stored form never contains the key in the clear
    expect(a.sealed.startsWith("v1.")).toBe(true);
    const key = decryptKey(a.sealed);
    expect(a.sealed).not.toContain(key.slice(2));
    expect(privateKeyToAccount(key).address.toLowerCase()).toBe(a.address);
  });

  it("refuses to open a key with a different secret, or a tampered one", async () => {
    const { newDepositKey, decryptKey } = await import("@/lib/payment/deposits");
    const { sealed } = newDepositKey();
    const parts = sealed.split(".");
    const tampered = [...parts.slice(0, 3), Buffer.from("x".repeat(66)).toString("base64")].join(".");
    expect(() => decryptKey(tampered)).toThrow();
    vi.stubEnv("DEPOSIT_KEY_SECRET", "another-secret-that-is-also-long-enough-99");
    expect(() => decryptKey(sealed)).toThrow();
  });

  it("will not run without a deposit secret", async () => {
    vi.stubEnv("DEPOSIT_KEY_SECRET", "");
    const { newDepositKey } = await import("@/lib/payment/deposits");
    expect(() => newDepositKey()).toThrow(/DEPOSIT_KEY_SECRET/);
  });
});

describe("sweep fee", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("keeps 0.01 of the token by default, a set amount, or nothing", async () => {
    const { sweepFeeAtomic } = await import("@/lib/payment/deposits");
    vi.stubEnv("PAYMENT_SWEEP_FEE", "");
    expect(sweepFeeAtomic()).toBe(BigInt(0));
    vi.stubEnv("PAYMENT_SWEEP_FEE", "0.02");
    expect(sweepFeeAtomic()).toBe(BigInt(2) * BigInt(10) ** BigInt(16));
    vi.unstubAllEnvs();
    expect(sweepFeeAtomic()).toBe(BigInt(10) ** BigInt(16));
  });

  it("never keeps more than a tenth of the dollar", async () => {
    const { sweepFeeAtomic } = await import("@/lib/payment/deposits");
    vi.stubEnv("PAYMENT_SWEEP_FEE", "0.5");
    expect(sweepFeeAtomic()).toBe(BigInt(10) ** BigInt(17));
  });
});
