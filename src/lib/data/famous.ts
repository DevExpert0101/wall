import "server-only";
import { cache } from "react";
import { FAMOUS_SENTENCES, type FamousSentence } from "@/lib/content/famous-sentences";
import { hasSupabaseConfig, isSimulation } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/admin";

type Row = { id: string; text: string; author: string; source: string | null; style: string; tags: string[] };

/**
 * The famous sentences from history, from the database (public.famous_sentences,
 * tagged famous / from-history). Falls back to the bundled list when there is no
 * database (local practice) or it cannot be reached, so the wall is never bare.
 */
export const loadFamousSentences = cache(async (): Promise<FamousSentence[]> => {
  if (isSimulation() || !hasSupabaseConfig()) return [...FAMOUS_SENTENCES];
  try {
    const db = createServiceSupabase();
    const { data, error } = await db
      .from("famous_sentences")
      .select("id, text, author, source, style, tags")
      .contains("tags", ["famous", "from-history"])
      .order("position", { ascending: true });
    if (error || !data || data.length === 0) return [...FAMOUS_SENTENCES];
    return (data as Row[]).map((r) => ({ id: r.id, text: r.text, author: r.author, ...(r.source ? { source: r.source } : {}) }));
  } catch {
    return [...FAMOUS_SENTENCES];
  }
});

/** A day's selection from a list: the same for everyone on that UTC day. */
export function pickForDay(all: FamousSentence[], count: number, at: Date = new Date()): FamousSentence[] {
  const day = Math.floor(at.getTime() / 86_400_000);
  const n = all.length;
  const picked: FamousSentence[] = [];
  for (let i = 0; i < Math.min(count, n); i += 1) picked.push(all[(day * 7 + i * 23) % n]!);
  return picked;
}
