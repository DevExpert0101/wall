import "server-only";

import { buildCanonicalArchive, type SealedArchive } from "@/lib/archive/canonical";
import { publishArchiveCopies } from "@/lib/archive/copies";
import { readFrozenArchive } from "@/lib/archive/frozen";
import { loadFrozenArchive, storeFrozenArchive } from "@/lib/archive/frozen-store";
import { buildArchiveManifest } from "@/lib/archive/manifest";
import { loadEditionLedger } from "@/lib/data/editions";
import { hasSupabaseConfig, isSimulation } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/admin";
import type { EventSnapshot } from "@/lib/types";

export async function persistArchiveMetadata(
  event: Pick<EventSnapshot, "id" | "archiveUri" | "proofTx">,
  sealed: SealedArchive,
  extras?: { archiveUri?: string | null; proofTx?: string | null },
) {
  if (isSimulation() || !hasSupabaseConfig()) return;
  if (event.id === "local" || event.id.startsWith("local-")) return;
  const db = createServiceSupabase();
  // ISSUE-012: fingerprints are write-once. A retry never replaces a recorded seal.
  const { error } = await db
    .from("events")
    .update({ archive_hash: sealed.archiveHash, merkle_root: sealed.merkleRoot })
    .eq("id", event.id)
    .is("archive_hash", null);
  if (error) {
    throw new Error("Could not persist archive fingerprints.");
  }
  const links: Record<string, string> = {};
  if (extras?.archiveUri && !event.archiveUri) links.archive_uri = extras.archiveUri;
  if (extras?.proofTx && !event.proofTx) links.proof_tx = extras.proofTx;
  if (Object.keys(links).length === 0) return;
  const { error: linkError } = await db.from("events").update(links).eq("id", event.id);
  if (linkError) {
    throw new Error("Could not persist archive links.");
  }
}

/** Freeze, hash, record, and copy the public dataset after stewardship finishes a Wall. */
export async function sealFinalizedEdition(event: EventSnapshot): Promise<SealedArchive> {
  // ISSUE-012: the sealed bytes are stored once, before the fingerprint is recorded.
  // A retry reuses them instead of rebuilding from the (possibly since-moderated) ledger.
  const existing = await loadFrozenArchive(event.id);
  let sealed: SealedArchive;
  if (existing) {
    sealed = readFrozenArchive(existing);
  } else {
    const messages = await loadEditionLedger(event);
    const built = buildCanonicalArchive({ event, messages });
    const stored = await storeFrozenArchive(event.id, built);
    sealed = stored ? readFrozenArchive(stored) : built;
  }
  const manifest = buildArchiveManifest({
    archive: sealed,
    replicaUri: event.archiveUri,
    proofRef: event.proofTx,
  });
  await persistArchiveMetadata(event, sealed);
  const published = await publishArchiveCopies({ archive: sealed, manifest });
  await persistArchiveMetadata(event, sealed, {
    archiveUri: published.archiveUri,
    proofTx: published.proofRef,
  });
  return sealed;
}
