import "server-only";

import type { SealedArchive } from "@/lib/archive/canonical";
import { freezeArchive, type FrozenArchive } from "@/lib/archive/frozen";
import { hasSupabaseConfig, isSimulation } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/admin";

function usesDatabase(eventId: string): boolean {
  if (isSimulation() || !hasSupabaseConfig()) return false;
  return eventId !== "local" && !eventId.startsWith("local-");
}

/** The sealed bytes for this Wall, or null when it was never frozen (or in simulation). */
export async function loadFrozenArchive(eventId: string): Promise<FrozenArchive | null> {
  if (!usesDatabase(eventId)) return null;
  const db = createServiceSupabase();
  const { data, error } = await db
    .from("sealed_archives")
    .select("canonical_json, archive_hash")
    .eq("event_id", eventId)
    .maybeSingle();
  if (error) throw new Error("Could not read the sealed archive.");
  if (!data) return null;
  return { text: data.canonical_json as string, archiveHash: data.archive_hash as string };
}

/**
 * Store the sealed bytes once. If a copy already exists (a retry or a race), the
 * existing copy wins and is returned, so every caller agrees on one seal.
 */
export async function storeFrozenArchive(eventId: string, sealed: SealedArchive): Promise<FrozenArchive | null> {
  if (!usesDatabase(eventId)) return null;
  const frozen = freezeArchive(sealed);
  const db = createServiceSupabase();
  const { error } = await db.from("sealed_archives").insert({
    event_id: eventId,
    archive_hash: frozen.archiveHash,
    merkle_root: sealed.merkleRoot,
    canonical_json: frozen.text,
  });
  if (error && error.code !== "23505") {
    throw new Error("Could not store the sealed archive.");
  }
  if (error) {
    const existing = await loadFrozenArchive(eventId);
    if (!existing) throw new Error("Could not store the sealed archive.");
    return existing;
  }
  return frozen;
}
