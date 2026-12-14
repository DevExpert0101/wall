import { afterEach, describe, expect, it } from "vitest";
import { resetMemoryRateLimits } from "@/lib/data/rate-limit";
import { ABUSE_LIMITS } from "@/lib/abuse/keys";
import { POST } from "./route";

function send(ip: string) {
  return POST(
    new Request("http://x/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ name: "page_view", metadata: {} }),
    }),
  );
}

afterEach(() => resetMemoryRateLimits());

describe("POST /api/analytics (ISSUE-009)", () => {
  it("rate-limits one IP and leaves others alone", async () => {
    const [limit] = ABUSE_LIMITS.analytics.ip;
    for (let i = 0; i < limit; i += 1) {
      expect((await send("203.0.113.9")).status).not.toBe(429);
    }
    expect((await send("203.0.113.9")).status).toBe(429);
    expect((await send("203.0.113.10")).status).not.toBe(429);
  });
});
