import { beforeEach, describe, expect, it, vi } from "vitest";

const verifyMessageClaim = vi.fn();
const issueClaimSession = vi.fn();
const getEventSnapshot = vi.fn();
const loadSealedEdition = vi.fn();

vi.mock("@/lib/ownership/claim", () => ({
  assertClaimNotLocked: vi.fn(),
  rateLimitClaim: vi.fn(),
  recordClaimAttempt: vi.fn(),
  verifyMessageClaim,
}));
vi.mock("@/lib/ownership/claim-session", () => ({
  consumeClaimChallenge: vi.fn(),
  issueClaimSession,
}));
vi.mock("@/lib/data/event", () => ({ eventSlug: () => "wall-2", getEventSnapshot }));
vi.mock("@/lib/data/editions", () => ({ loadSealedEdition }));

const { POST } = await import("./route");

function claim(body: object) {
  return POST(
    new Request("http://x/api/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/claim (ISSUE-006)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getEventSnapshot.mockResolvedValue({ id: "event-2", phase: "live" });
    loadSealedEdition.mockResolvedValue({ id: "event-1", phase: "archived" });
    verifyMessageClaim.mockResolvedValue({ messageId: "m-7", won: true, nominated: false });
  });

  it("lets a past Victor claim on their sealed Wall while Wall 2 is live", async () => {
    const res = await claim({ publicNumber: 7, wallKey: "x".repeat(20), edition: 1 });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(loadSealedEdition).toHaveBeenCalledWith(1);
    expect(verifyMessageClaim).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: "event-1", publicNumber: 7, editionNumber: 1 }),
    );
    expect(body.won).toBe(true);
    expect(issueClaimSession).toHaveBeenCalledWith(expect.objectContaining({ won: true }));
  });

  it("uses the current Wall without an edition, and a live Wall never wins", async () => {
    const res = await claim({ publicNumber: 7, wallKey: "x".repeat(20) });
    const body = await res.json();
    expect(loadSealedEdition).not.toHaveBeenCalled();
    expect(verifyMessageClaim).toHaveBeenCalledWith(expect.objectContaining({ eventId: "event-2" }));
    expect(body.won).toBe(false);
  });
});
