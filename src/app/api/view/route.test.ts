import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/view/route";
import { resetSimulationState, simulatedMessageList } from "@/lib/data/simulation";
import { resetMemoryRateLimits } from "@/lib/data/rate-limit";

afterEach(() => {
  resetSimulationState();
  resetMemoryRateLimits();
});

function view(messageId: string, ip = "203.0.113.7") {
  return POST(
    new Request("http://localhost/api/view", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ messageId }),
    }),
  );
}

describe("POST /api/view", () => {
  it("counts a visitor once per sentence per day, and a second visitor again", async () => {
    const message = simulatedMessageList()[0]!;
    const first = await (await view(message.id)).json();
    const again = await (await view(message.id)).json();
    const other = await (await view(message.id, "198.51.100.9")).json();
    expect(first.viewCount).toBe(1);
    expect(again.viewCount).toBe(1);
    expect(other.viewCount).toBe(2);
    expect(simulatedMessageList().find((m) => m.id === message.id)?.viewCount).toBe(2);
  });

  it("refuses a sentence that does not exist", async () => {
    const res = await view("00000000-0000-4000-8000-000000009999");
    expect(res.status).toBe(404);
  });
});
