import type { MonumentEntry } from "@/lib/monument/types";

/** The newest sealed Victor whose sentence is still public. */
export function latestVictor(entries: MonumentEntry[] | undefined | null): MonumentEntry | null {
  let latest: MonumentEntry | null = null;
  for (const entry of entries ?? []) {
    if (entry.isRemoved) continue;
    if (!latest || entry.monumentNumber > latest.monumentNumber) latest = entry;
  }
  return latest;
}
