import { beforeEach, describe, expect, it, vi } from "vitest";

/** ISSUE-012: a seal retry must never replace an archive fingerprint already recorded. */

type Call = { patch: Record<string, unknown>; eq: [string, unknown][]; is: [string, unknown][] };
const calls: Call[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/env")>()),
  isSimulation: () => false,
  hasSupabaseConfig: () => true,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createServiceSupabase: () => ({
    from: () => ({
      update: (patch: Record<string, unknown>) => {
        const call: Call = { patch, eq: [], is: [] };
        calls.push(call);
        const chain = {
          eq: (col: string, value: unknown) => (call.eq.push([col, value]), chain),
          is: (col: string, value: unknown) => (call.is.push([col, value]), chain),
          then: (resolve: (v: { error: null }) => unknown) => Promise.resolve({ error: null }).then(resolve),
        };
        return chain;
      },
    }),
  }),
}));

const { persistArchiveMetadata } = await import("@/lib/archive/seal");

const sealed = { archiveHash: "a".repeat(64), merkleRoot: "b".repeat(64) } as never;

beforeEach(() => {
  calls.length = 0;
});

describe("persistArchiveMetadata", () => {
  it("writes fingerprints only where none is recorded yet", async () => {
    await persistArchiveMetadata({ id: "event-1", archiveUri: null, proofTx: null }, sealed);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.patch).toEqual({ archive_hash: "a".repeat(64), merkle_root: "b".repeat(64) });
    expect(calls[0]!.is).toContainEqual(["archive_hash", null]);
  });

  it("writes copy links separately and never with the fingerprints", async () => {
    await persistArchiveMetadata({ id: "event-1", archiveUri: null, proofTx: null }, sealed, {
      archiveUri: "https://example.org/a.json",
      proofTx: "0xproof",
    });
    expect(calls).toHaveLength(2);
    expect(calls[1]!.patch).toEqual({ archive_uri: "https://example.org/a.json", proof_tx: "0xproof" });
  });
});
