import { describe, expect, it } from "vitest";
import { DEFAULT_RPC_URLS } from "@/lib/constants";
import { contentSecurityPolicy, createCspNonce, serializeJsonLd } from "@/lib/security/csp";

describe("content security policy", () => {
  it("issues a nonce policy that forbids plugins and does not embed secrets", () => {
    const nonce = "test-nonce-value";
    const header = contentSecurityPolicy(nonce, false);
    expect(header).toContain("object-src 'none'");
    expect(header).toContain(`'nonce-${nonce}'`);
    expect(header).toContain("frame-ancestors 'none'");
    expect(header).not.toContain("challenges.cloudflare.com");
    expect(header).not.toMatch(/SERVICE_ROLE|TURNSTILE_SECRET|eyJ/);
    expect(header).not.toContain("unsafe-eval");
    expect(header).toContain("style-src 'self' 'unsafe-inline'");
    expect(header).not.toMatch(/style-src [^;]*nonce/);
  });

  it("mints a unique nonce for each HTML request", () => {
    const first = createCspNonce();
    const second = createCspNonce();
    expect(first).toMatch(/^[A-Za-z0-9+/=]+$/);
    expect(first).not.toBe(second);
    expect(contentSecurityPolicy(first, false)).toContain(`'nonce-${first}'`);
  });

  it("can lock inline scripts to hashes so HTML does not need a per-request nonce", async () => {
    const { pageScriptHashes, siteJsonLdScript } = await import("@/lib/security/csp");
    const hashes = await pageScriptHashes();
    const header = contentSecurityPolicy("", false, hashes);
    expect(header).toContain(`'sha256-${hashes[0]}'`);
    expect(header).toContain(`'sha256-${hashes[1]}'`);
    expect(header).not.toContain("'nonce-");
    expect(siteJsonLdScript()).toContain("WebSite");
    expect(siteJsonLdScript()).not.toContain("EventMovedOnline");
  });

  it("allows eval only in development", () => {
    expect(contentSecurityPolicy("n", true)).toContain("unsafe-eval");
    expect(contentSecurityPolicy("n", true)).toContain("unsafe-inline");
    expect(contentSecurityPolicy("n", true)).not.toContain("strict-dynamic");
  });

  it("allows wallet balance reads from both configured BSC RPC origins in production", () => {
    const sources = contentSecurityPolicy("n", false).match(/connect-src ([^;]+)/)?.[1]?.split(" ");
    for (const url of Object.values(DEFAULT_RPC_URLS)) {
      expect(sources).toContain(new URL(url).origin);
    }
  });

  it("does not force HTTPS on local LAN development", () => {
    expect(contentSecurityPolicy("n", true)).not.toContain("upgrade-insecure-requests");
    expect(contentSecurityPolicy("n", false)).toContain("upgrade-insecure-requests");
  });
});

describe("JSON-LD serialization", () => {
  it("escapes script breakouts in serialized JSON", () => {
    const html = serializeJsonLd({
      name: "THE WALL",
      description: "</script><script>alert(1)</script>",
    });
    expect(html).not.toContain("</script>");
    expect(html).toContain("\\u003c/script\\u003e");
  });
});
