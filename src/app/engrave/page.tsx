import type { Metadata } from "next";
import { EngraveStone } from "@/components/engrave-stone";
import { StonePage } from "@/components/stone-margin";
import { loadEvent } from "@/lib/data/load";
import { siteUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Engrave your words",
  description: "Carve one sentence into The Wall for $1. The most answered sentence of the day is kept forever.",
  alternates: { canonical: `${siteUrl()}/engrave` },
};

export default async function EngravePage() {
  const event = await loadEvent();
  return (
    <StonePage>
      <EngraveStone event={event} />
    </StonePage>
  );
}
