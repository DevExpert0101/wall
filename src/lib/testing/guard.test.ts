import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { assertAutomatedTestSafe, classifyTestTarget } from "@/lib/testing/guard";

describe("automated test guard", () => {
  it("allows the local mock and BSC testnet", () => {
    expect(() =>
      assertAutomatedTestSafe({
        VERCEL_ENV: "preview",
        PAYMENT_NETWORK: "bsc-testnet",
        NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
      }),
    ).not.toThrow();
    expect(
      classifyTestTarget({
        PAYMENT_NETWORK: "bsc-testnet",
        TEST_BASE_URL: "http://127.0.0.1:3000",
      }),
    ).toBe("local");
  });

  it("refuses production, mainnet, and the live origin", () => {
    expect(() => assertAutomatedTestSafe({ VERCEL_ENV: "production" })).toThrow(AppError);
    expect(() => assertAutomatedTestSafe({ PAYMENT_NETWORK: "bsc" })).toThrow(AppError);
    expect(() => assertAutomatedTestSafe({ NEXT_PUBLIC_PAYMENT_NETWORK: "bsc" })).toThrow(AppError);
    expect(() =>
      assertAutomatedTestSafe({
        PAYMENT_NETWORK: "bsc-testnet",
        TEST_BASE_URL: "https://www.thewall.com",
      }),
    ).toThrow(AppError);
  });
});
