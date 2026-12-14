import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listAdminReports } from "@/lib/admin/data";
import { dismissReport } from "@/lib/admin/actions";
import { getSimulatedMessage, resetSimulationState } from "@/lib/data/simulation";
import { POST } from "./route";

vi.mock("server-only", () => ({}));

function report(body: object) {
  return POST(
    new Request("http://x/api/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SIMULATE_LIVE", "true");
  resetSimulationState();
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetSimulationState();
});

describe("POST /api/report in local mode (ISSUE-010)", () => {
  it("records a report the admin console can see and dismiss", async () => {
    const message = getSimulatedMessage(1);
    const res = await report({ messageId: message.id, category: "hate", detail: "slur" });
    expect(res.status).toBe(200);

    const [row] = await listAdminReports();
    expect(row).toMatchObject({
      messageId: message.id,
      publicNumber: 1,
      category: "hate",
      detail: "slur",
      status: "open",
    });

    await dismissReport({
      adminId: "local-admin",
      reportId: row!.id,
      reason: "other",
      confirm: true,
      confirmText: "DISMISS",
    });
    expect((await listAdminReports())[0]?.status).toBe("reviewed");
  });

  it("returns 404 for a message that does not exist", async () => {
    const res = await report({
      messageId: "00000000-0000-4000-8000-999999999999",
      category: "hate",
    });
    expect(res.status).toBe(404);
  });
});
