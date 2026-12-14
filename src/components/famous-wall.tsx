"use client";

import { useState } from "react";
import { EngravedWall } from "@/components/engraved-wall";
import { StoneModal } from "@/components/stone-modal";
import { famousStone, type FamousSentence } from "@/lib/content/famous-sentences";
import type { WallBlock } from "@/lib/wall/engraved-layout";

export function FamousWall({
  sentences,
  idPrefix,
  label,
}: {
  sentences: readonly FamousSentence[];
  idPrefix: string;
  label: string;
}) {
  const [opened, setOpened] = useState<{ block: WallBlock; from: DOMRect } | null>(null);

  return (
    <>
      <EngravedWall
        idPrefix={idPrefix}
        label={label}
        minCourses={1}
        sentences={sentences.map(famousStone)}
        onOpen={(block, from) => setOpened({ block, from })}
      />
      {opened ? <StoneModal block={opened.block} from={opened.from} onClose={() => setOpened(null)} /> : null}
    </>
  );
}
