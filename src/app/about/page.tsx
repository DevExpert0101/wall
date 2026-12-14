import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/faq";
import { FeedbackForm } from "@/components/feedback-form";
import { StonePage } from "@/components/stone-margin";
import { DISCOVERY_METHODS } from "@/lib/wall/discovery";
import { siteUrl } from "@/lib/utils";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "About",
  description: "What The Wall is, how payment works, and how moderation keeps the monument legible.",
  alternates: { canonical: `${siteUrl()}/about` },
};

export default function AboutPage() {
  return (
    <StonePage>
      <div className="stone-course">
        <section className="stone-block is-feature span-6">
          <p className="stone-kicker">About The Wall</p>
          <h1 className="mt-3">A monument, not a feed.</h1>
          <p className="mx-auto mt-5 max-w-2xl">
            One week. One dollar. One sentence. Each event has a Wall anyone can read or write on. The winning
            sentence joins the <Link href="/monument">Monument</Link> when its Wall is sealed.
          </p>
        </section>

        <section className="stone-block span-3">
          <h2 className="text-2xl">What it is</h2>
          <p className="mt-3">
            A Wall usually opens for a week. $1 writes one 140-character sentence. When the clock hits zero,
            writing stops. Sealed Walls keep their numbers and event names in <Link href="/history">History</Link>.
          </p>
        </section>

        <section className="stone-block span-3">
          <h2 className="text-2xl">What stays</h2>
          <p className="mt-3">
            When a Wall is sealed, its public sentences are frozen, fingerprinted, and
            offered for download. You can check a sealed Wall without signing in.
          </p>
        </section>

        <section className="stone-block span-2">
          <h2 className="text-2xl">Your name, or none</h2>
          <p className="mt-3">
            No accounts, avatars, or follower counts. Sign your sentence if you want to; leave it blank and it
            stays anonymous.
          </p>
        </section>

        <section className="stone-block span-2">
          <h2 className="text-2xl">Payment</h2>
          <p className="mt-3">
            Pay $1 once. No account. The site checks the payment on its own. The same payment cannot publish two
            sentences, and payment is not your name.
          </p>
        </section>

        <section id="safety" className="stone-block span-2">
          <h2 className="text-2xl">Moderation</h2>
          <p className="mt-3">
            Sentences are screened before payment when possible. Violations can still be removed; the number
            stays, and the line becomes “Message removed under archive policy.”
          </p>
        </section>

        <section className="stone-block span-4">
          <h2 className="text-2xl">Discovery</h2>
          <p className="mt-3">
            Everyone looking at the same Wall sees the same lists. Nothing is personalized, there are no paid
            boosts, and the most answered sentences rise to the middle of the wall.
          </p>
          <ul className="mt-4 space-y-3">
            {DISCOVERY_METHODS.map((method) => (
              <li key={method.id}>
                <strong>{method.title}.</strong> {method.body}
              </li>
            ))}
          </ul>
        </section>

        <section className="stone-block span-2">
          <h2 className="text-2xl">Watching</h2>
          <p className="mt-3">
            Most people only watch. <Link href="/watch">/watch</Link> is the free deck, and /watch/stream drops
            the site chrome for streams and hall screens. It never shows wallets, keys, or emails.
          </p>
        </section>

        <section className="stone-block span-3">
          <h2 className="text-2xl">Your Wall Key</h2>
          <p className="mt-3">
            Before you pay, you receive a Wall Key: the only way to prove a sentence is yours or to claim a
            prize. The Ownership Receipt contains it, so never share it. The Certificate is safe to share. We
            cannot recover a lost key.
          </p>
        </section>

        <section className="stone-block span-3">
          <h2 className="text-2xl">The winner</h2>
          <p className="mt-3">
            <Link href="/claim">/claim</Link> announces each sealed Wall&apos;s winning sentence and its final 🔥.
            The owner proves it with their Wall Key; delivery details are asked only after that.
          </p>
        </section>

        <section className="stone-block span-6">
          <p className="stone-kicker">Questions</p>
          <div className="mt-4">
            <Faq />
          </div>
        </section>
      </div>
      <FeedbackForm />
    </StonePage>
  );
}
