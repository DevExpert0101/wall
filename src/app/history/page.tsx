import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { StonePage } from "@/components/stone-margin";
import { eventHistoryPath, groupWallsByEvent, wallEventOf } from "@/lib/content/occasions";
import { loadArchiveEditions } from "@/lib/data/load";
import { isSimulation } from "@/lib/env";
import type { EditionSummary } from "@/lib/types";
import { editionPath, formatCount, formatPublicDate, formatWallEdition, siteUrl } from "@/lib/utils";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "History",
  description: "Browse every sealed Wall by event, with its winning sentence and complete archive.",
  alternates: { canonical: `${siteUrl()}/history` },
};

type Props = { searchParams: Promise<{ occasion?: string | string[] }> };

/** Rows of a six-column course: every row is full, so the wall has no holes. */
const ROWS = [[2, 4], [2, 2, 2], [4, 2], [3, 3], [2, 2, 2]] as const;
function spansFor(count: number): number[] {
  const spans: number[] = [];
  let left = count;
  for (let r = 0; left > 0; r += 1) {
    const row = ROWS[r % ROWS.length]!;
    if (left >= row.length) {
      spans.push(...row);
      left -= row.length;
    } else {
      // the last row: share six columns between what is left
      spans.push(...(left === 1 ? [6] : [3, 3]));
      left = 0;
    }
  }
  return spans;
}

/**
 * History: every sealed Wall, newest first, each its own stone with the
 * sentence that won it. Categories are the occasions Walls were opened for.
 */
export default async function HistoryPage({ searchParams }: Props) {
  if (isSimulation()) await connection();
  const { occasion } = await searchParams;
  const editions = await loadArchiveEditions().catch(() => [] as EditionSummary[]);
  const groups = groupWallsByEvent(
    [...editions].sort((a, b) => b.editionNumber - a.editionNumber),
    (wall) => wallEventOf(wall.themeSlug, wall.title),
  );
  const selected = groups.find(({ event }) => event.slug === occasion);
  const shown = selected ? [selected] : groups;

  return (
    <StonePage>
      <div className="stone-course">
        <section className="stone-block is-feature span-6">
          <p className="stone-kicker">History</p>
          <h1 className="mt-3">Past event walls</h1>
          <p className="mx-auto mt-5 max-w-2xl">
            Read the walls from past events. Each stone shows the winning sentence and opens the complete sealed Wall.
          </p>
        </section>

        <nav className="stone-block span-6 history-filters" aria-label="Filter by event">
          <Link href="/history" className="history-chip" data-active={!selected} aria-current={!selected ? "page" : undefined}>
            All <span>{formatCount(editions.length)}</span>
          </Link>
          {groups.map(({ event, walls }) => (
            <Link
              key={event.slug}
              href={eventHistoryPath(event.slug)}
              className="history-chip"
              data-active={selected?.event.slug === event.slug}
              aria-current={selected?.event.slug === event.slug ? "page" : undefined}
            >
              <span aria-hidden="true">{event.mark}</span> {event.label} <span>{formatCount(walls.length)}</span>
            </Link>
          ))}
        </nav>

        {shown.length === 0 ? (
          <section className="stone-block span-6">
            <p>
              No Wall has been sealed yet. <Link href="/">Explore the current Wall</Link>.
            </p>
          </section>
        ) : null}

      </div>
      {shown.map(({ event, walls }) => {
        const spans = spansFor(walls.length);
        return (
          <section className="stone-course" aria-label={`${event.label} Walls`} key={event.slug}>
            <header className="stone-block span-6 history-event-heading">
              <h2><span aria-hidden="true">{event.mark}</span> {event.label}</h2>
            </header>
            {walls.map((wall, index) => (
              <Link key={wall.id} href={editionPath(wall.editionNumber)} className={`stone-block history-stone span-${spans[index]}`}>
                <p className="stone-kicker">{event.label}</p>
                <h3 className="mt-2 text-2xl">{formatWallEdition(wall.editionNumber)}</h3>
                <p className="mt-1 text-sm opacity-80">
                  {formatPublicDate(wall.startsAt)} · {formatCount(wall.totalMessages)} {wall.totalMessages === 1 ? "sentence" : "sentences"}
                </p>
                {wall.winning ? (
                  <blockquote className="history-winner">
                    {wall.winning.isRemoved ? wall.winning.text : `“${wall.winning.text}”`}
                    <span>Victor · {formatCount(wall.winning.reactionCount)} 🔥</span>
                  </blockquote>
                ) : <p className="mt-3 italic opacity-80">This Wall has no Victor.</p>}
              </Link>
            ))}
          </section>
        );
      })}
    </StonePage>
  );
}
