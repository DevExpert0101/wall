import type { Metadata } from "next";
import Link from "next/link";
import { FamousWall } from "@/components/famous-wall";
import { loadFamousSentences } from "@/lib/data/famous";

export const metadata: Metadata = {
  title: "Words that lasted",
  description: "Famous sentences and the people who left them, cut into the same stone as everyone else's.",
};

export default async function WordsPage() {
  const famous = await loadFamousSentences();
  return (
    <main className="victors-page">
      <header className="victors-page-head">
        <p className="kicker">From history</p>
        <h1 className="section-title">Words that lasted</h1>
        <p className="lede">
          {famous.length} sentences that people kept saying long after they were said. Yours goes on
          the same stone, for $1.
        </p>
      </header>
      <FamousWall idPrefix="words" label="Famous sentences and their authors" sentences={famous} />
      <p className="victors-page-empty">
        <Link href="/wall" className="victor-link">
          Read today&apos;s Wall →
        </Link>
      </p>
    </main>
  );
}
