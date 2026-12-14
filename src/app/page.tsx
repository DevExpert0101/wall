import type { Metadata } from "next";
import { HomeWall } from "@/components/home-wall";
import { JsonLd } from "@/components/json-ld";
import { loadFamousSentences, pickForDay } from "@/lib/data/famous";
import { loadEvent } from "@/lib/data/load";
import { listMessages } from "@/lib/data/messages";
import { publicMessageForPhase } from "@/lib/event/state";
import { publicPageMetadata } from "@/lib/share/metadata";
import { editionNumberOf } from "@/lib/utils";
import { feedSortForPhase } from "@/lib/wall/feed";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const event = await loadEvent();
  return publicPageMetadata({ event, path: "/", kind: "countdown" });
}

export default async function HomePage() {
  const event = await loadEvent();
  const [page, all] = await Promise.all([
    listMessages({ eventId: event.id, sort: feedSortForPhase(event.phase, "rising"), limit: 50, endsAt: event.endsAt }).catch(() => ({
      messages: [],
      nextCursor: null,
    })),
    loadFamousSentences(),
  ]);
  // today's famous words first, then the rest, so the wall never repeats itself
  const todays = pickForDay(all, 18);
  const famous = [...todays, ...all.filter((f) => !todays.includes(f))];

  return (
    <main className="flex flex-1 flex-col">
      <JsonLd event={event} />
      <HomeWall
        key={`${event.id}:${editionNumberOf(event)}`}
        event={event}
        initialMessages={page.messages.map((m) => publicMessageForPhase(m, event.phase))}
        initialCursor={page.nextCursor}
        famous={famous}
      />
    </main>
  );
}
