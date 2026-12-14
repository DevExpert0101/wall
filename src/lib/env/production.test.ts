import { describe, expect, it } from "vitest";
import {
  assertProductionEnv,
  evaluateProductionEnv,
  isNextProductionBuild,
  isVercelProduction,
  productionConfigIssues,
} from "@/lib/env/production";
import { AppError } from "@/lib/errors";

const valid = {
  vercelEnv: "production",
  siteUrl: "https://thewall.example",
  supabaseUrl: "https://abc.supabase.co",
  anonKey: "anon-key-value",
  serviceRole: "service-role-key-value-20",
  publicNetwork: "bsc",
  serverNetwork: "bsc",
  serverTreasury: "0x1111111111111111111111111111111111111111",
  gasKey: `0x${"a1".repeat(32)}`,
  depositSecret: "x".repeat(32),
  simulateLive: "false",
};

describe("production environment contract", () => {
  it("accepts a complete live configuration without a Turnstile pair", () => {
    expect(evaluateProductionEnv(valid)).toEqual([]);
    expect(() => assertProductionEnv({
      VERCEL_ENV: valid.vercelEnv,
      NEXT_PUBLIC_SITE_URL: valid.siteUrl,
      NEXT_PUBLIC_SUPABASE_URL: valid.supabaseUrl,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: valid.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: valid.serviceRole,
      NEXT_PUBLIC_PAYMENT_NETWORK: valid.publicNetwork,
      PAYMENT_NETWORK: valid.serverNetwork,
      PAYMENT_TREASURY_ADDRESS: valid.serverTreasury,
      PAYMENT_GAS_PRIVATE_KEY: valid.gasKey,
      DEPOSIT_KEY_SECRET: valid.depositSecret,
      NEXT_PUBLIC_TREASURY_ADDRESS: "0x2222222222222222222222222222222222222222",
    })).not.toThrow();
    expect(isVercelProduction("production")).toBe(true);
    expect(isVercelProduction("preview")).toBe(false);
    expect(isNextProductionBuild("phase-production-build")).toBe(true);
    expect(isNextProductionBuild("phase-production-server")).toBe(false);
  });

  it("rejects localhost, simulation, and the zero treasury", () => {
    const problems = evaluateProductionEnv({
      ...valid,
      siteUrl: "http://localhost:3000",
      serverTreasury: "0x0000000000000000000000000000000000000000",
      simulateLive: "true",
      simulateArchive: "true",
    });
    expect(problems).toHaveLength(3);
  });

  it("rejects a network mismatch", () => {
    const problems = evaluateProductionEnv({
      ...valid,
      publicNetwork: "bsc-testnet",
      serverNetwork: "bsc",
    });
    expect(problems.some((item) => item.includes("must match"))).toBe(true);
  });

  it("rejects a non-BSC network", () => {
    const problems = evaluateProductionEnv({ ...valid, publicNetwork: "base", serverNetwork: "base" });
    expect(problems.some((item) => item.includes("bsc or bsc-testnet"))).toBe(true);
  });

  it("keeps the treasury secret and requires the sweep keys", () => {
    expect(
      evaluateProductionEnv({ ...valid, serverTreasury: undefined }).some((item) =>
        item.includes("PAYMENT_TREASURY_ADDRESS"),
      ),
    ).toBe(true);
    for (const gasKey of [undefined, "0x1234", "a1".repeat(32), `0x${"0".repeat(64)}`, `0x${"f".repeat(64)}`]) {
      expect(
        evaluateProductionEnv({ ...valid, gasKey }).some((item) => item.includes("PAYMENT_GAS_PRIVATE_KEY")),
      ).toBe(true);
    }
    for (const depositSecret of [undefined, "short", " ".repeat(40)]) {
      expect(
        evaluateProductionEnv({ ...valid, depositSecret }).some((item) => item.includes("DEPOSIT_KEY_SECRET")),
      ).toBe(true);
    }
  });

  it("uses the Vercel production host when the legacy alias is configured", () => {
    const issues = productionConfigIssues({
      VERCEL_ENV: "production",
      NEXT_PUBLIC_SITE_URL: "https://thewall.vercel.com",
      VERCEL_PROJECT_PRODUCTION_URL: "the-wall-dev.vercel.app",
    });
    expect(issues).not.toContain("siteOrigin");
    expect(issues).toContain("depositEncryption");
    expect(issues).toContain("gasWallet");
  });

  it("does not throw when Vercel env is not production", () => {
    expect(() => assertProductionEnv({ ...process.env, VERCEL_ENV: "preview" })).not.toThrow();
  });

  it("throws in Vercel production when the contract fails", () => {
    expect(() =>
      assertProductionEnv({
        ...process.env,
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
      }),
    ).toThrow(AppError);
  });
});
