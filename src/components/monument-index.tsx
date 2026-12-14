import { MonumentWall } from "@/components/monument-wall";
import { wallEventOf } from "@/lib/content/occasions";
import type { MonumentCatalog } from "@/lib/monument/types";
import { formatCount, formatEditionNumber, monumentPath } from "@/lib/utils";
import type { WallSentence } from "@/lib/wall/engraved-layout";

export function MonumentIndex({ catalog }: { catalog: MonumentCatalog }) {
  const victors = [...catalog.entries].sort((a, b) => b.monumentNumber - a.monumentNumber);
  const newest = victors.find((entry) => !entry.isRemoved)?.id;
  const sentences: WallSentence[] = victors.map((entry) => {
    const event = wallEventOf(entry.themeSlug, entry.themeTitle);
    return {
      id: entry.id,
      text: entry.text,
      author: entry.isRemoved ? null : entry.authorName,
      publicNumber: entry.originalPublicNumber,
      reactionCount: entry.finalReactionCount,
      href: monumentPath(entry.monumentNumber),
      gilded: entry.id === newest,
      meta: `${event.label} · Wall ${formatEditionNumber(entry.editionNumber)} · ${formatCount(entry.finalReactionCount)} 🔥`,
    };
  });
  return <MonumentWall sentences={sentences} featuredId={newest} />;
}
