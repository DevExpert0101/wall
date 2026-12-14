import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildCanonicalArchive } from "@/lib/archive/canonical";
import { freezeArchive, type FrozenArchive } from "@/lib/archive/frozen";
import type { EventSnapshot, PublicMessage } from "@/lib/types";

/** ISSUE-012: sealing stores the bytes once; a retry reuses them instead of rebuilding. */

const store = { frozen: null as FrozenArchive | null, writes: 0 };
const ledger = vi.fn<() => Promise<PublicMessage[]>>();

vi.mock("@/lib/archive/frozen-store", () => ({
  loadFrozenArchive: async () => store.frozen,
  storeFrozenArchive: async (_id: string, sealed: Parameters<typeof freezeArchive>[0]) => {
    store.writes += 1;
    store.frozen ??= freezeArchive(sealed);
    return store.frozen;
  },
}));
vi.mock("@/lib/data/editions", () => ({ loadEditionLedger: () => ledger() }));
vi.mock("@/lib/archive/copies", () => ({
  publishArchiveCopies: async () => ({ archiveUri: null, proofRef: null }),
}));

const { sealFinalizedEdition } = await import("@/lib/archive/seal");

const event = {
  id: "local-event",
  slug: "the-wall",
  title: "THE WALL",
  editionNumber: 1,
  startsAt: "2026-12-01T00:00:00.000Z",
  endsAt: "2026-12-02T00:00:00.000Z",
  finalizedAt: "2026-12-02T00:05:00.000Z",
  totalMessages: 1,
  totalReactions: 0,
} as EventSnapshot;

const visible = {
  id: "m-1",
  publicNumber: 1,
  text: "Sealed as written.",
  isRemoved: false,
  reactionCount: 0,
  finalRank: 1,
  publishedAt: "2026-12-01T01:00:00.000Z",
} as PublicMessage;

beforeEach(() => {
  store.frozen = null;
  store.writes = 0;
  ledger.mockReset();
});

describe("sealFinalizedEdition", () => {
  it("freezes the archive on the first seal", async () => {
    ledger.mockResolvedValue([visible]);
    const sealed = await sealFinalizedEdition(event);
    expect(store.writes).toBe(1);
    expect(store.frozen?.archiveHash).toBe(sealed.archiveHash);
    expect(sealed.archiveHash).toBe(buildCanonicalArchive({ event, messages: [visible] }).archiveHash);
  });

  it("reuses the frozen bytes on a retry even after a removal", async () => {
    ledger.mockResolvedValue([visible]);
    const first = await sealFinalizedEdition(event);

    ledger.mockResolvedValue([{ ...visible, isRemoved: true, text: "[removed]" }]);
    const retry = await sealFinalizedEdition(event);
    expect(retry.archiveHash).toBe(first.archiveHash);
    expect(retry.messages[0]!.text).toBe("Sealed as written.");
    expect(store.writes).toBe(1);
    expect(ledger).toHaveBeenCalledTimes(1);
  });
});
