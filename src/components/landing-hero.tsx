"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ClosedMonument } from "@/components/closed-monument";
import { Countdown } from "@/components/countdown";
import { Laurel } from "@/components/laurel";
import { PrimaryCta } from "@/components/primary-cta";
import { PublishDialog } from "@/components/publish-dialog";
import { MonumentTitle } from "@/components/monument-title";
import { SharePanel } from "@/components/share-panel";
import { useSyncedNow } from "@/lib/event/clock";
import {
  eventPresentation,
  formatEventInstant,
  phaseAfterClock,
  publishUrgencyLine,
  remainingNotice,
} from "@/lib/event/remaining";
import { reconcilePublicPhase } from "@/lib/event/state";
import { FIRST_HUNDRED_LINE, JUST_OPENED_TITLE, WAITING_PATH, firstHundredLine, launchMoment } from "@/lib/launch/cold-start";
import { sharePayloadForEvent } from "@/lib/share/copy";
import type { MonumentCatalog, MonumentEntry } from "@/lib/monument/types";
import type { EventSnapshot } from "@/lib/types";
import { editionNumberOf, formatCount, formatPublicNumber, formatWallEdition } from "@/lib/utils";

/** What the hero needs to show today's leader. A VictorRaceLeader or a PublicMessage fits. */
export type HeroLeader = { publicNumber: number; text: string; reactionCount: number; authorName?: string | null };

export { latestVictor } from "@/lib/monument/latest";
import { latestVictor } from "@/lib/monument/latest";

export function LandingHero({
  event,
  featured = null,
  monument = null,
}: {
  event: EventSnapshot;
  featured?: HeroLeader | null;
  monument?: MonumentCatalog | null;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(event);
  const [phase, setPhase] = useState(event.phase);
  const [serverNow, setServerNow] = useState(event.serverNow);
  const [catalog, setCatalog] = useState(monument);
  const [freshIds, setFreshIds] = useState<string[]>([]);
  const [eventSource, setEventSource] = useState(event);
  const [monumentSource, setMonumentSource] = useState(monument);
  const viewRef = useRef(view);
  const seenMonumentIds = useRef(new Set(monument?.entries.map((entry) => entry.id) ?? []));
  if (event !== eventSource) {
    setEventSource(event);
    setView(event);
    setPhase(event.phase);
    setServerNow(event.serverNow);
  }
  if (monument !== monumentSource) {
    setMonumentSource(monument);
    setCatalog(monument);
  }
  const now = useSyncedNow(serverNow);
  const clock = phaseAfterClock(phase, view.startsAt, view.endsAt, now);
  const clockPhase = clock.phase;
  const remaining = clock.remaining;
  const target = clockPhase === "upcoming" ? view.startsAt : view.endsAt;
  const presentation = eventPresentation(clockPhase, remaining);
  const writable = clockPhase === "live" && remaining > 0;
  const nearOpen = clockPhase === "upcoming" && remaining <= 120_000;
  const closed = clockPhase === "finalizing" || clockPhase === "archived";
  const notice = remainingNotice(presentation, remaining);
  const urgency = publishUrgencyLine(presentation);
  const edition = editionNumberOf(view);

  useEffect(() => {
    viewRef.current = view;
  });

  useEffect(() => {
    for (const entry of monument?.entries ?? []) seenMonumentIds.current.add(entry.id);
  }, [monument]);

  useEffect(() => {
    let cancelled = false;
    let carveTimer = 0;
    async function refreshMonument() {
      try {
        const res = await fetch("/api/monument", { cache: "no-store" });
        const data = await res.json();
        if (cancelled || !data || !Array.isArray(data.entries) || !data.canvas) return;
        const added = data.entries
          .filter((row: { id?: unknown }) => typeof row.id === "string" && !seenMonumentIds.current.has(row.id))
          .map((row: { id: string }) => row.id);
        for (const id of added) seenMonumentIds.current.add(id);
        setCatalog({
          entries: data.entries,
          sealedCount: typeof data.sealedCount === "number" ? data.sealedCount : data.entries.length,
          capacity: data.capacity ?? null,
          canvas: data.canvas,
        });
        if (added.length === 0) return;
        setFreshIds(added);
        window.clearTimeout(carveTimer);
        carveTimer = window.setTimeout(() => {
          setFreshIds((current) => current.filter((id) => !added.includes(id)));
        }, 1800);
      } catch {
        // keep the last sealed stone
      }
    }
    async function refresh() {
      try {
        const res = await fetch("/api/event", { cache: "no-store" });
        const data = await res.json();
        if (cancelled) return;
        if (typeof data.serverNow === "string") setServerNow(data.serverNow);
        if (typeof data.phase !== "string") return;
        const current = viewRef.current;
        const nextStarts = typeof data.startsAt === "string" ? data.startsAt : current.startsAt;
        const nextEnds = typeof data.endsAt === "string" ? data.endsAt : current.endsAt;
        const nextEdition =
          typeof data.editionNumber === "number" ? data.editionNumber : current.editionNumber;
        setPhase((previous) =>
          reconcilePublicPhase({
            reported: data.phase,
            endsAt: nextEnds,
            now: typeof data.serverNow === "string" ? data.serverNow : current.serverNow,
            previous,
            startsAt: nextStarts,
            previousStartsAt: current.startsAt,
            editionNumber: nextEdition,
            previousEditionNumber: current.editionNumber,
          }),
        );
        setView((currentView) => ({
          ...currentView,
          phase: data.phase,
          startsAt: nextStarts,
          endsAt: nextEnds,
          editionNumber: nextEdition,
          totalMessages:
            typeof data.totalMessages === "number" ? data.totalMessages : currentView.totalMessages,
          totalReactions:
            typeof data.totalReactions === "number" ? data.totalReactions : currentView.totalReactions,
          serverNow: typeof data.serverNow === "string" ? data.serverNow : currentView.serverNow,
        }));
      } catch {
        // keep the last good phase
      }
      void refreshMonument();
    }
    void refresh();
    const id = window.setInterval(() => {
      if (document.hidden) return;
      void refresh();
    }, nearOpen || closed ? 5_000 : 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearTimeout(carveTimer);
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [closed, nearOpen]);

  const label =
    clockPhase === "upcoming"
      ? "Until The Wall opens"
      : clockPhase === "live"
        ? "Until The Wall closes"
        : "The Wall has closed";

  const victor = latestVictor(catalog?.entries);
  const live =
    presentation === "live" ||
    presentation === "final-hour" ||
    presentation === "final-ten" ||
    presentation === "final-minute" ||
    presentation === "final-seconds";

  return (
    <section className="sun-hero" data-presentation={presentation}>
      <header className="sun-hero-head">
        <p className="sun-hero-motto">One day · One dollar · One sentence</p>
        <MonumentTitle title={event.title} className="monument-title sun-hero-title" />
        <p className="sun-hero-pitch">
          Anyone can write one sentence for $1. When the day ends, the sentence with the most 🔥
          is carved here, forever.
        </p>
      </header>

      <VictorTablet entry={victor} fresh={Boolean(victor && freshIds.includes(victor.id))} />

      <div className="sun-today" aria-label="Today's Wall">
        <div className="sun-today-status">
          {presentation === "upcoming" ? (
            <p className="kicker">Today&apos;s Wall opens {formatEventInstant(view.startsAt)}</p>
          ) : presentation === "closed" ? (
            <p className="kicker">Today&apos;s Wall is closed</p>
          ) : notice ? (
            <p className="hero-live hero-remain-notice">{notice}</p>
          ) : (
            <p className="hero-live">
              <span className="live-dot" aria-hidden="true" />
              Today&apos;s Wall is open
            </p>
          )}
        </div>

        {presentation === "closed" ? (
          <ClosedMonument
            editionNumber={edition}
            totalMessages={view.totalMessages}
            sealed={clockPhase === "archived"}
          />
        ) : (
          <div className={live ? "hero-clock hero-clock-live" : "hero-clock"}>
            <Countdown
              targetIso={target}
              serverNow={serverNow}
              nowMs={now}
              label={label}
              phase={clockPhase}
            />
          </div>
        )}

        {writable ? (
          featured && presentation !== "final-minute" && presentation !== "final-seconds" ? (
            <HeroLeaderLine message={featured} edition={edition} />
          ) : (
            <HeroLiveStats messages={view.totalMessages} reactions={view.totalReactions} />
          )
        ) : presentation === "upcoming" ? (
          <p className="hero-activity">The waiting room is open. Today&apos;s stone is still blank.</p>
        ) : null}

        <TodayTotals
          messages={view.totalMessages}
          reactions={view.totalReactions}
          phase={clockPhase}
        />

        {urgency ? <p className="hero-urgency-copy">{urgency}</p> : null}

        {presentation !== "closed" ? (
          <div className="hero-actions">
            <PrimaryCta
              phase={writable ? "live" : clockPhase === "live" ? "finalizing" : clockPhase}
              onPublish={() => setOpen(true)}
              className="hero-cta hero-cta-thumb"
            />
            <Link href="/watch" className="btn btn-line hero-secondary">
              Watch the Wall
            </Link>
          </div>
        ) : null}

        {presentation === "upcoming" ? (
          <div className="hero-share">
            <SharePanel
              payload={sharePayloadForEvent({ ...view, phase: "upcoming", serverNow }, WAITING_PATH)}
              via="event"
              primaryLabel="Share the opening"
            />
          </div>
        ) : null}

        <p className="hero-trust">
          {presentation === "closed"
            ? "The day is over. The stone does not reopen."
            : "Reading is free. $1 writes one sentence. The most 🔥 is carved forever."}
        </p>
      </div>

      <PublishDialog
        open={open}
        onOpenChange={setOpen}
        enabled={writable}
        endsAt={view.endsAt}
        serverNow={serverNow}
        editionNumber={editionNumberOf(view)}
      />
    </section>
  );
}

/** The newest Victor, carved large: the promise of the site in one sentence. */
function VictorTablet({ entry, fresh }: { entry: MonumentEntry | null; fresh: boolean }) {
  if (!entry) {
    return (
      <figure className="victor-tablet is-blank" aria-label="The Victor's stone">
        <Laurel className="victor-laurel" />
        <p className="kicker victor-kicker">Carved forever</p>
        <blockquote className="victor-words">The first Victor&apos;s sentence will be carved here.</blockquote>
        <figcaption className="victor-caption">
          Write today. If yours has the most 🔥 when the clock ends, it is the one.
        </figcaption>
      </figure>
    );
  }
  return (
    <figure
      className={fresh ? "victor-tablet is-carving" : "victor-tablet"}
      aria-label="The latest Victor"
      data-monument-number={entry.monumentNumber}
    >
      <Laurel className="victor-laurel" />
      <p className="kicker victor-kicker">Carved forever · Victor of {formatWallEdition(entry.editionNumber)}</p>
      <blockquote className="victor-words">“{entry.text}”</blockquote>
      <figcaption className="victor-caption">
        <span>Message {formatPublicNumber(entry.originalPublicNumber)}</span>
        <span aria-hidden="true">·</span>
        <span>{formatCount(entry.finalReactionCount)} 🔥</span>
        <span aria-hidden="true">·</span>
        <Link href="/monument" className="victor-link">
          Every Victor →
        </Link>
      </figcaption>
    </figure>
  );
}

function HeroLeaderLine({ message, edition }: { message: HeroLeader; edition: number }) {
  return (
    <figure className="hero-witness">
      <figcaption className="kicker">Leading today</figcaption>
      <blockquote>“{message.text}”</blockquote>
      <p className="hero-witness-author">{message.authorName ? `— ${message.authorName}` : "Anonymous"}</p>
      <p className="hero-witness-meta">
        {formatWallEdition(edition)} · Message {formatPublicNumber(message.publicNumber)} ·{" "}
        {formatCount(message.reactionCount)} 🔥
      </p>
    </figure>
  );
}

function TodayTotals({
  messages,
  reactions,
  phase,
}: {
  messages: number;
  reactions: number;
  phase: EventSnapshot["phase"];
}) {
  const clock = phase === "live" ? "Open" : phase === "upcoming" ? "Soon" : "Closed";
  return (
    <dl className="today-totals" aria-label="Wall totals">
      <div>
        <dt>Sentences</dt>
        <dd>{formatCount(messages)}</dd>
      </div>
      <div>
        <dt>🔥 given</dt>
        <dd className="text-flame">{formatCount(reactions)}</dd>
      </div>
      <div>
        <dt>The clock</dt>
        <dd className={phase === "live" ? "text-ember" : undefined}>
          {phase === "live" ? <span className="live-dot" aria-hidden="true" /> : null}
          {clock}
        </dd>
      </div>
    </dl>
  );
}

function HeroLiveStats({ messages, reactions }: { messages: number; reactions: number }) {
  const moment = launchMoment({ phase: "live", totalMessages: messages });
  if (messages === 0 && reactions === 0) {
    return (
      <div className="hero-activity">
        <p>{JUST_OPENED_TITLE}</p>
        <p className="mt-2">{FIRST_HUNDRED_LINE}</p>
      </div>
    );
  }
  return moment === "just_opened" ? <p className="hero-activity">{firstHundredLine(messages)}</p> : null;
}
