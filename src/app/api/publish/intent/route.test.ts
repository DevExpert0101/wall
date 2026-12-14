import { afterEach, describe, expect, it, vi } from "vitest";
import { AppError, ERROR_CODES } from "@/lib/errors";

/** ISSUE-022: a misconfigured production deployment never starts a checkout. */

const protect = vi.fn();
vi.mock("@/lib/abuse/protect", () => ({ protectAnonymousWrite: (...args: unknown[]) => protect(...args) }));

const { POST } = await import("@/app/api/publish/intent/route");

afterEach(() => {
  vi.unstubAllEnvs();
  protect.mockReset();
});

function checkout() {
  return POST(
    new Request("http://localhost/api/publish/intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "A sentence that should not be sold." }),
    }),
  );
}

describe("POST /api/publish/intent in production", () => {
  it("reaches the rate limiter without a browser token or Cloudflare keys", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://the-wall-dev.vercel.app");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-for-test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-key-for-test");
    vi.stubEnv("PAYMENT_NETWORK", "bsc");
    vi.stubEnv("NEXT_PUBLIC_PAYMENT_NETWORK", "bsc");
    vi.stubEnv("PAYMENT_TREASURY_ADDRESS", `0x${"1".repeat(40)}`);
    vi.stubEnv("NEXT_PUBLIC_TREASURY_ADDRESS", undefined);
    vi.stubEnv("PAYMENT_GAS_PRIVATE_KEY", `0x${"a1".repeat(32)}`);
    vi.stubEnv("DEPOSIT_KEY_SECRET", "x".repeat(32));
    vi.stubEnv("ADMIN_EMAILS", "ops@example.com");
    vi.stubEnv("NEXT_PUBLIC_SIMULATE_LIVE", "false");
    vi.stubEnv("NEXT_PUBLIC_SIMULATE_ARCHIVE", "false");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", undefined);
    vi.stubEnv("TURNSTILE_SECRET_KEY", undefined);
    protect.mockRejectedValue(new AppError(ERROR_CODES.RATE_LIMITED, "Too many requests.", 429));

    const res = await checkout();
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ code: "RATE_LIMITED" });
    expect(protect).toHaveBeenCalledWith({ request: expect.any(Request), action: "intent" });
  });

  it("refuses with 503 before any work when the production contract fails", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", undefined);
    const res = await checkout();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe("CONFIG");
    expect(body.error).toMatch(/publishing is paused/i);
    expect(JSON.stringify(body)).not.toMatch(/SUPABASE|TURNSTILE|treasury/i);
    expect(protect).not.toHaveBeenCalled();
  });
});
