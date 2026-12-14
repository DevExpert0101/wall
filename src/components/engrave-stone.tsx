"use client";

import { useState } from "react";
import { PublishDialog } from "@/components/publish-dialog";
import { useSyncedNow } from "@/lib/event/clock";
import { formatWallCountdown, phaseAfterClock } from "@/lib/event/remaining";
import type { EventSnapshot } from "@/lib/types";
import { editionNumberOf, formatCount, wallTitle } from "@/lib/utils";

/** The Engrave page: one large stone that invites your sentence, and the steps beside it. */
export function EngraveStone({ event }: { event: EventSnapshot }) {
  const [open, setOpen] = useState(false);
  const now = useSyncedNow(event.serverNow);
  const clock = phaseAfterClock(event.phase, event.startsAt, event.endsAt, now);
  const writable = clock.phase === "live" && clock.remaining > 0;
  return (
    <>
      <div className="stone-course engrave-course">
        <section className="stone-block is-feature span-6">
          <p className="stone-kicker">Engrave</p>
          <h1 className="mt-3">{wallTitle(event)}</h1>
          {event.themeQuestion ? <p className="mx-auto mt-4 max-w-2xl">{event.themeQuestion}</p> : null}
          <p className="mx-auto mt-5 max-w-2xl">
            {writable
              ? `One sentence, one dollar. ${formatWallCountdown(clock.remaining)} remaining. ${formatCount(event.totalMessages)} ${event.totalMessages === 1 ? "sentence" : "sentences"} on the Wall.`
              : clock.phase === "upcoming"
                ? `The Wall opens in ${formatWallCountdown(clock.remaining)}.`
                : "Engraving for this event has ended."}
          </p>
        </section>

        <section className="stone-block span-2">
          <p className="stone-kicker">First</p>
          <h2 className="mt-2 text-2xl">Write one sentence</h2>
          <p className="mt-2">Up to 140 characters. Sign it with your name, or leave it anonymous.</p>
        </section>
        <section className="stone-block span-2">
          <p className="stone-kicker">Then</p>
          <h2 className="mt-2 text-2xl">Keep your Wall Key</h2>
          <p className="mt-2">It is the only proof the sentence is yours. We cannot recover it.</p>
        </section>
        <section className="stone-block span-2">
          <p className="stone-kicker">Last</p>
          <h2 className="mt-2 text-2xl">Pay $1, once</h2>
          <p className="mt-2">Your sentence is carved with its number. If it gathers the most 🔥, it stays forever.</p>
        </section>

        <button
          type="button"
          className="stone-block stone-button span-6"
          onClick={() => setOpen(true)}
          disabled={!writable}
        >
          <span className="engrave-action-label">
            {writable ? "Begin engraving — $1" : "Engraving is closed right now"}
          </span>
        </button>
      </div>
      <PublishDialog
        open={open}
        onOpenChange={setOpen}
        enabled={writable}
        endsAt={event.endsAt}
        serverNow={event.serverNow}
        editionNumber={editionNumberOf(event)}
      />
    </>
  );
}
