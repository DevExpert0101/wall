"use client";

import { useSyncExternalStore } from "react";

/** The README's Discovery ranking (src/lib/ranking.ts): the same lists for everyone. */
export type WallSort = "rising" | "hot" | "new" | "random" | "gems" | "final";

export const WALL_MODES: { id: WallSort; label: string; short: string; hint: string }[] = [
  { id: "rising", label: "Rising", short: "Rising", hint: "Gathering 🔥 fastest right now" },
  { id: "hot", label: "Most 🔥", short: "Most 🔥", hint: "The most answered today" },
  { id: "new", label: "New", short: "New", hint: "Just carved" },
  { id: "random", label: "Random", short: "Random", hint: "A fair shuffle, the same for this visit" },
  { id: "gems", label: "Hidden gems", short: "Gems", hint: "Loved, but not yet loud" },
  { id: "final", label: "Final hour", short: "Final", hint: "Written in the last hour of this Wall" },
];

/** Shared between the navbar's mode stones and the home wall. */
let mode: WallSort = "rising";
const listeners = new Set<() => void>();

export function setWallMode(next: WallSort) {
  if (next === mode) return;
  mode = next;
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useWallMode(): WallSort {
  return useSyncExternalStore(subscribe, () => mode, () => "rising" as WallSort);
}
