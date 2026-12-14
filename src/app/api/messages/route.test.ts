import { beforeEach, describe, expect, it, vi } from "vitest";

const listSpectatorPage = vi.fn();
const listMessages = vi.fn();

vi.mock("@/lib/data/event", () => ({
  cacheForPhase: () => "public, max-age=1",
  eventSlug: () => "wall-1",
  getEventSnapshot: vi.fn(async () => ({
    id: "event-1",
    phase: "live",
    endsAt: "2099-01-01T00:00:00.000Z",
    serverNow: "2026-12-02T00:00:00.000Z",
  })),
}));
vi.mock("@/lib/data/editions", () => ({ loadSealedEdition: vi.fn() }));
vi.mock("@/lib/data/load", () => ({ listSpectatorPage }));
vi.mock("@/lib/data/messages", () => ({ listMessages, searchPublicMessages: vi.fn() }));

const { GET } = await import("./route");

describe("GET /api/messages (ISSUE-005)", () => {
  beforeEach(() => {
    listSpectatorPage.mockReset().mockResolvedValue({
      messages: [],
      nextCursor: "24",
      lanes: { a: "rising" },
    });
    listMessages.mockReset().mockResolvedValue({ messages: [], nextCursor: null });
  });

  it("serves the spectator weave when mix=1 on rising", async () => {
    const res = await GET(new Request("http://x/api/messages?sort=rising&mix=1&cursor=12&limit=12"));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(listSpectatorPage).toHaveBeenCalledWith(
      expect.objectContaining({ id: "event-1" }),
      { limit: 12, cursor: "12" },
    );
    expect(listMessages).not.toHaveBeenCalled();
    expect(body.lanes).toEqual({ a: "rising" });
    expect(body.nextCursor).toBe("24");
  });

  it("keeps the plain list without mix", async () => {
    const res = await GET(new Request("http://x/api/messages?sort=rising"));
    expect(res.status).toBe(200);
    expect(listSpectatorPage).not.toHaveBeenCalled();
    expect(listMessages).toHaveBeenCalledOnce();
  });

  it("ignores mix for other sorts", async () => {
    await GET(new Request("http://x/api/messages?sort=new&mix=1"));
    expect(listSpectatorPage).not.toHaveBeenCalled();
    expect(listMessages).toHaveBeenCalledOnce();
  });
});
