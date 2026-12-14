import { afterEach, describe, expect, it, vi } from "vitest";
import { ADMIN_NETWORK_ERROR, adminFetch } from "@/components/admin/request";

afterEach(() => vi.unstubAllGlobals());

describe("adminFetch (ISSUE-013)", () => {
  it("turns a network failure into a readable error instead of rejecting", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(adminFetch("/api/admin/stats")).resolves.toEqual({
      ok: false,
      status: 0,
      data: { error: ADMIN_NETWORK_ERROR },
    });
  });

  it("turns a non-JSON error page into a readable error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>502</html>", { status: 502 })));
    const res = await adminFetch("/api/admin/event");
    expect(res.ok).toBe(false);
    expect(res.data.error).toMatch(/502/);
  });

  it("passes JSON replies through", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ event: { phase: "live" } }), { status: 200 })),
    );
    await expect(adminFetch("/api/admin/event")).resolves.toEqual({
      ok: true,
      status: 200,
      data: { event: { phase: "live" } },
    });
  });
});
