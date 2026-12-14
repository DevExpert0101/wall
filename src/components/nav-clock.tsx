"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useSyncedNow } from "@/lib/event/clock";
import { formatWallCountdown, phaseAfterClock } from "@/lib/event/remaining";
import type { EventSnapshot } from "@/lib/types";
import { formatCount, formatEditionNumber, wallTitle } from "@/lib/utils";

type Pulse = Pick<
  EventSnapshot,
  "id" | "phase" | "startsAt" | "endsAt" | "serverNow" | "totalMessages" | "editionNumber" | "title" | "themeQuestion"
>;

/**
 * One poll of /api/event for the home Wall and navigation, every 30 seconds
 * while the page is visible.
 */
let current: Pulse | null = null;
let timer = 0;
const listeners = new Set<() => void>();

export function updateWallPulse(pulse: Pulse) {
  if (current && pulse.serverNow <= current.serverNow) return;
  current = pulse;
  for (const listener of listeners) listener();
}

async function refresh() {
  try {
    const res = await fetch("/api/event", { cache: "no-store" });
    const data = await res.json();
    if (typeof data?.id !== "string" || typeof data?.phase !== "string" || typeof data.serverNow !== "string") return;
    updateWallPulse({
      id: data.id,
      phase: data.phase,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      serverNow: data.serverNow,
      totalMessages: typeof data.totalMessages === "number" ? data.totalMessages : 0,
      editionNumber: typeof data.editionNumber === "number" ? data.editionNumber : undefined,
      title: typeof data.title === "string" ? data.title : "",
      themeQuestion: typeof data.themeQuestion === "string" ? data.themeQuestion : null,
    });
  } catch {
    // keep the last good pulse
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    void refresh();
    timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.clearInterval(timer);
  };
}

export function useWallPulse(): Pulse | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}

export function NavClock() {
  const pulse = useWallPulse();
  const now = useSyncedNow(pulse?.serverNow ?? new Date(0).toISOString());
  if (!pulse) {
    return (
      <span className="nav-stone nav-clock" aria-hidden="true">
        <span className="nav-title">Carve your words into history</span>
        <span className="nav-clock-total">&nbsp;</span>
      </span>
    );
  }
  const clock = phaseAfterClock(pulse.phase, pulse.startsAt, pulse.endsAt, now);
  const live = clock.phase === "live" && clock.remaining > 0;
  const upcoming = clock.phase === "upcoming";
  const count = formatCount(pulse.totalMessages);
  const noun = pulse.totalMessages === 1 ? "sentence" : "sentences";
  const title = wallTitle(pulse);
  const edition = formatEditionNumber(pulse.editionNumber ?? 1);
  const time = formatWallCountdown(clock.remaining);
  const status = live ? `${time} remaining` : upcoming ? `Opens in ${time}` : clock.phase === "archived" ? "Sealed" : "Closed for review";
  const spoken = `${title} ${edition}. ${status}. ${count} ${noun} on the wall.`;
  return (
    <span className="nav-stone nav-clock" role="timer" aria-live="off" aria-label={spoken}>
      <span className="nav-title">{title} <span className="nav-wall-edition">{edition}</span></span>
      <span className="nav-clock-total">
        <span className="nav-title-time">{status}</span>{" · "}<strong>{count}</strong> {noun}
      </span>
    </span>
  );
}

/** Left of the nav: carve your own sentence, on the Engrave page. */
export function NavEngrave() {
  return (
    <Link href="/engrave" className="nav-stone nav-engrave">
      Engrave
    </Link>
  );
}
