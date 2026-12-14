import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { publishSimulatedMark, resetSimulationState } from "@/lib/data/simulation";
import { resetMemoryRateLimits } from "@/lib/data/rate-limit";
import { GET, POST } from "./route";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SIMULATE_LIVE", "true");
  resetSimulationState();
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetSimulationState();
  resetMemoryRateLimits();
});

describe("/api/certificate (ISSUE-014)", () => {
  it("reads the Wall Key from a POST body", async () => {
    const mark = publishSimulatedMark("A sentence with a private certificate.");
    const res = await POST(
      new Request("http://x/api/certificate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: mark.wallKey }),
      }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).publicNumber).toBe(mark.publicNumber);
  });

  it("refuses GET, so a Wall Key is never accepted in a URL", async () => {
    const res = await GET();
    expect(res.status).toBe(405);
  });

  it("has no page or image route that takes a Wall Key in its path (ISSUE-030)", async () => {
    const { existsSync } = await import("node:fs");
    const { join } = await import("node:path");
    expect(existsSync(join(process.cwd(), "src/app/certificate"))).toBe(false);
  });
});
