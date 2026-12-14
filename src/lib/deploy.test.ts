import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyPayments } from "@/lib/health";
import { buildErrorReport } from "@/lib/observability/report";
import { contentSecurityPolicy } from "@/lib/security/csp";
import robots from "@/app/robots";
import { ERROR_CODES, AppError } from "@/lib/errors";
import { getNetwork } from "@/lib/env";

describe("health classifiers", () => {
  it("treats the zero treasury as missing", () => {
    expect(classifyPayments("0x0000000000000000000000000000000000000000")).toBe("missing");
    expect(classifyPayments("0x1111111111111111111111111111111111111111")).toBe("ok");
  });
});

describe("error reports", () => {
  it("redacts IPs and does not include stack traces", () => {
    const report = buildErrorReport(new Error("failed for 203.0.113.9"), {
      path: "/wall",
      method: "GET",
    });
    expect(report.message).not.toContain("203.0.113.9");
    expect(JSON.stringify(report)).not.toMatch(/at /);
  });
});

describe("instrumentation", () => {
  it("does not crash the process when production env is incomplete", () => {
    const src = readFileSync("src/instrumentation.ts", "utf8");
    expect(src).not.toContain("assertProductionEnv");
    expect(src).toContain("evaluateProductionEnv");
    expect(src).toContain("console.error");
  });
});

describe("edge proxy matcher", () => {
  it("skips public read APIs and generated images so pulse traffic is not an Edge invoke", () => {
    const src = readFileSync("src/proxy.ts", "utf8");
    expect(src).toContain("api/");
    expect(src).toContain("opengraph-image");
    expect(src).toContain("twitter-image");
    expect(src).toContain("x-nonce");
  });
});

describe("twitter image route config", () => {
  it("declares runtime and revalidate in the twitter-image file so Next can see them", () => {
    const files = [
      "src/app/twitter-image.tsx",
      "src/app/open/twitter-image.tsx",
      "src/app/open/opengraph-image.tsx",
      "src/app/wall/twitter-image.tsx",
      "src/app/archive/twitter-image.tsx",
      "src/app/message/[number]/twitter-image.tsx",
      "src/app/monument/twitter-image.tsx",
      "src/app/monument/[number]/twitter-image.tsx",
      "src/app/archive/[edition]/[number]/twitter-image.tsx",
    ];
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      expect(src).toContain("export const runtime");
      expect(src).toContain("export const revalidate");
      expect(src).not.toMatch(/export \{[^}]*\bruntime\b/);
      expect(src).not.toMatch(/export \{[^}]*\brevalidate\b/);
    }
  });
});

describe("deploy surface", () => {
  it("allows Supabase and wallet connections in CSP", () => {
    const header = contentSecurityPolicy("nonce", false);
    expect(header).toContain("*.supabase.co");
    expect(header).toContain("*.coinbase.com");
    expect(header).toContain("*.walletconnect.com");
    expect(header).toContain("mainnet.base.org");
  });

  it("points robots at the sitemap and hides admin plus certificates", () => {
    const doc = robots();
    expect(doc.sitemap).toMatch(/sitemap\.xml$/);
    expect(doc.host).toBeTruthy();
    const rules = Array.isArray(doc.rules) ? doc.rules : [doc.rules];
    expect(JSON.stringify(rules)).toContain("/admin");
    expect(JSON.stringify(rules)).toContain("/certificate");
    expect(JSON.stringify(rules)).toContain("/claim");
  });
});

describe("network toggle", () => {
  it("rejects mismatched public and server networks", () => {
    const snapshot = {
      server: process.env.PAYMENT_NETWORK,
      pub: process.env.NEXT_PUBLIC_PAYMENT_NETWORK,
    };
    process.env.PAYMENT_NETWORK = "bsc";
    process.env.NEXT_PUBLIC_PAYMENT_NETWORK = "bsc-testnet";
    try {
      expect(() => getNetwork()).toThrow(AppError);
      try {
        getNetwork();
      } catch (error) {
        expect((error as AppError).code).toBe(ERROR_CODES.CONFIG);
      }
    } finally {
      if (snapshot.server === undefined) delete process.env.PAYMENT_NETWORK;
      else process.env.PAYMENT_NETWORK = snapshot.server;
      if (snapshot.pub === undefined) delete process.env.NEXT_PUBLIC_PAYMENT_NETWORK;
      else process.env.NEXT_PUBLIC_PAYMENT_NETWORK = snapshot.pub;
    }
  });
});
