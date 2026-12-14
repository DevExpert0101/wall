import { describe, expect, it } from "vitest";
import {
  acclaimOf,
  DESKTOP_SCALE,
  FAME_STEPS,
  fameStep,
  layoutEngravedWall,
  MOBILE_SCALE,
  wrapLines,
  type WallSentence,
} from "@/lib/wall/engraved-layout";

const TEXTS = [
  "If you are reading this in fifty years, I drove a night bus and I liked the quiet.",
  "I still have your hoodie. I wear it to take the trash out.",
  "Dad, I made it to Tuesday. That's all I had in me.",
  "I kept the voicemail. I know that's a little sad.",
  "Call your mother.",
  "We were here, and it was enough.",
  "Somebody please water the plant on the fourth floor of the library.",
];

const sentences: WallSentence[] = TEXTS.map((text, i) => ({
  id: `m-${i + 1}`,
  text,
  publicNumber: i + 1,
  reactionCount: 10 - i,
}));

describe("layoutEngravedWall", () => {
  for (const [name, scale] of [
    ["wide", DESKTOP_SCALE],
    ["narrow", MOBILE_SCALE],
  ] as const) {
    it(`engraves every sentence exactly once (${name})`, () => {
      const wall = layoutEngravedWall(sentences, scale);
      const engraved = wall.blocks.flatMap((b) => (b.sentence ? [b.sentence.id] : []));
      expect(engraved).toEqual(sentences.map((s) => s.id));
    });

    it(`fills every course edge to edge, with no gaps or overlaps (${name})`, () => {
      const wall = layoutEngravedWall(sentences, scale);
      const rows = new Map<number, typeof wall.blocks>();
      for (const block of wall.blocks) rows.set(block.y, [...(rows.get(block.y) ?? []), block]);
      for (const row of rows.values()) {
        const sorted = [...row].sort((a, b) => a.x - b.x);
        expect(sorted[0]!.x).toBe(0);
        for (let i = 1; i < sorted.length; i += 1) {
          expect(sorted[i]!.x).toBeCloseTo(sorted[i - 1]!.x + sorted[i - 1]!.width, 0);
        }
        const last = sorted[sorted.length - 1]!;
        expect(last.x + last.width).toBeCloseTo(scale.width, 0);
      }
      const bottom = Math.max(...wall.blocks.map((b) => b.y + b.height));
      expect(wall.height).toBeCloseTo(bottom, 0);
    });

    it(`keeps each sentence's text box inside its stone (${name})`, () => {
      for (const block of layoutEngravedWall(sentences, scale).blocks) {
        expect(block.text.x).toBeGreaterThanOrEqual(block.x);
        expect(block.text.x + block.text.width).toBeLessThanOrEqual(block.x + block.width + 0.1);
        expect(block.text.y + block.text.height).toBeLessThanOrEqual(block.y + block.height);
        expect(block.text.width).toBeGreaterThan(0);
      }
    });

    it(`gives every stone room for its wrapped lines (${name})`, () => {
      for (const block of layoutEngravedWall(sentences, scale).blocks) {
        if (!block.sentence) continue;
        const size = block.fame!.size;
        const lines = wrapLines(block.sentence.text, block.text.width, scale, size);
        expect(block.text.height).toBeGreaterThanOrEqual(lines * scale.lineHeight * size + scale.metaHeight - scale.joint);
      }
    });
  }

  it("draws the same wall for the same sentences, and a different one for others", () => {
    const a = layoutEngravedWall(sentences);
    const b = layoutEngravedWall(sentences);
    expect(a).toEqual(b);
    const c = layoutEngravedWall(sentences.slice(1));
    expect(c.blocks.map((x) => x.points)).not.toEqual(a.blocks.map((x) => x.points));
  });

  it("stays a wall on a quiet day: blank stones fill the courses", () => {
    const quiet = layoutEngravedWall([], DESKTOP_SCALE, { minCourses: 2 });
    expect(quiet.blocks.length).toBeGreaterThan(2);
    expect(quiet.blocks.every((b) => b.sentence === null)).toBe(true);
    expect(new Set(quiet.blocks.map((b) => b.y)).size).toBe(2);
  });

  it("on a phone, a sentence takes its whole course instead of sharing it with blanks", () => {
    const narrow = layoutEngravedWall(sentences.slice(0, 3), MOBILE_SCALE);
    for (const block of narrow.blocks) {
      if (block.sentence) expect(block.width).toBeCloseTo(MOBILE_SCALE.width, 0);
    }
  });
});

describe("stones fit their sentences", () => {
  it("cuts a short sentence a narrower stone than a long one", () => {
    const wall = layoutEngravedWall(
      [
        { id: "short", text: "Call your mother.", publicNumber: 1, reactionCount: 1 },
        { id: "long", text: TEXTS[6]!, publicNumber: 2, reactionCount: 1 },
      ],
      DESKTOP_SCALE,
    );
    const short = wall.blocks.find((b) => b.sentence?.id === "short")!;
    const long = wall.blocks.find((b) => b.sentence?.id === "long")!;
    expect(short.width).toBeLessThan(long.width);
    expect(short.width).toBeLessThan(DESKTOP_SCALE.width / 2);
  });

  it("never stretches a sentence stone far past its fit; a blank stone takes the rest", () => {
    const wall = layoutEngravedWall([{ id: "one", text: "Call your mother.", publicNumber: 1, reactionCount: 1 }]);
    const one = wall.blocks.find((b) => b.sentence)!;
    expect(one.width).toBeLessThan(DESKTOP_SCALE.width * 0.5);
    expect(wall.blocks.some((b) => b.sentence === null && b.y === one.y)).toBe(true);
  });

  it("draws shared, wavering joints: a stone's outline is not a plain rectangle", () => {
    const wall = layoutEngravedWall(sentences, DESKTOP_SCALE);
    // the wall's top edge is straight; any lower course sits on a wavering joint
    const block = wall.blocks.find((b) => b.y > 0)!;
    const tops = block.points.slice(0, 6).map(([, y]) => y);
    expect(new Set(tops).size).toBeGreaterThan(1);
  });
});

describe("fame steps", () => {
  const wall = layoutEngravedWall([
    { id: "crown", text: "Call your mother.", publicNumber: 1, reactionCount: 400 },
    { id: "mid", text: "Call your sister.", publicNumber: 2, reactionCount: 12 },
    { id: "new", text: "Call your brother.", publicNumber: 3, reactionCount: 0 },
  ]);
  const fame = (id: string) => wall.blocks.find((b) => b.sentence?.id === id)!.fame!;

  it("sets the font size in clear steps by how much the crowd answered", () => {
    expect(fame("crown").size).toBe(FAME_STEPS[4]);
    expect(fame("new").size).toBe(FAME_STEPS[0]);
    expect(fame("mid").size).toBeGreaterThan(fame("new").size);
    expect(fame("mid").size).toBeLessThan(fame("crown").size);
  });

  it("crowns exactly one sentence: the most answered", () => {
    expect(wall.blocks.filter((b) => b.fame?.crowned).map((b) => b.sentence!.id)).toEqual(["crown"]);
  });

  it("crowns nobody on a wall nobody has answered yet", () => {
    const quiet = layoutEngravedWall([{ id: "a", text: "Hello.", publicNumber: 1, reactionCount: 0 }]);
    expect(quiet.blocks.some((b) => b.fame?.crowned)).toBe(false);
  });

  it("gives a bigger engraving a stone big enough for it", () => {
    expect(wall.blocks.find((b) => b.sentence?.id === "crown")!.width).toBeGreaterThan(
      wall.blocks.find((b) => b.sentence?.id === "new")!.width,
    );
  });

  it("maps acclaim to steps at fifths", () => {
    expect([0, 0.19, 0.2, 0.45, 0.6, 0.79, 0.8, 1].map(fameStep)).toEqual([0, 0, 1, 2, 3, 3, 4, 4]);
  });
});

describe("wrapLines", () => {
  it("wraps on words and grows with the text", () => {
    expect(wrapLines("Call your mother.", 400, DESKTOP_SCALE)).toBe(1);
    expect(wrapLines(TEXTS[0]!, 200, DESKTOP_SCALE)).toBeGreaterThan(wrapLines(TEXTS[0]!, 500, DESKTOP_SCALE));
  });

  it("breaks a single very long word across lines", () => {
    expect(wrapLines("a".repeat(120), 200, DESKTOP_SCALE)).toBeGreaterThan(3);
  });
});

describe("acclaimOf", () => {
  it("gives the most-answered sentence full weight and scales the rest by 🔥 and views", () => {
    const a = acclaimOf([
      { id: "loud", text: "x", publicNumber: 1, reactionCount: 400 },
      { id: "mid", text: "x", publicNumber: 2, reactionCount: 20 },
      { id: "seen", text: "x", publicNumber: 3, reactionCount: 20, views: 300 },
      { id: "new", text: "x", publicNumber: 4, reactionCount: 0 },
    ]);
    expect(a.get("loud")).toBe(1);
    expect(a.get("new")).toBe(0);
    expect(a.get("mid")!).toBeGreaterThan(0.4);
    expect(a.get("seen")!).toBeGreaterThan(a.get("mid")!);
  });

  it("is all zero on a wall nobody has answered yet", () => {
    const a = acclaimOf([{ id: "a", text: "x", publicNumber: 1, reactionCount: 0 }]);
    expect(a.get("a")).toBe(0);
  });
});

describe("the footer fits", () => {
  it("cuts a stone wide enough for its source and author, even for a two-word sentence", () => {
    const wall = layoutEngravedWall([
      { id: "f", text: "Still I rise.", publicNumber: 0, reactionCount: 0, author: "Maya Angelou", meta: "From history", acclaim: 0.5 },
    ]);
    const stone = wall.blocks.find((b) => b.sentence)!;
    const needed = ("From history".length * DESKTOP_SCALE.metaGlyph) + ("— Maya Angelou".length * DESKTOP_SCALE.authorGlyph);
    expect(stone.text.width).toBeGreaterThanOrEqual(needed);
  });
});

describe("the centred wall", () => {
  const today = Array.from({ length: 30 }, (_, i) => ({
    id: `m${i}`,
    text: `Sentence number ${i} on the wall, written by somebody today.`,
    publicNumber: i + 1,
    reactionCount: 30 - i,
  }));

  it("puts the most answered sentence on one feature stone in the middle, spanning courses", async () => {
    const { layoutCentredWall } = await import("@/lib/wall/engraved-layout");
    const wall = layoutCentredWall(today, { ...DESKTOP_SCALE, width: 2600 }, { span: 3 });
    const feature = wall.blocks.find((b) => b.sentence?.id === "m0")!;
    expect(feature.fame?.crowned).toBe(true);
    expect(feature.x + feature.width / 2).toBeCloseTo(1300, -1);
    expect(feature.y + feature.height / 2).toBeGreaterThan(wall.height * 0.3);
    expect(feature.y + feature.height / 2).toBeLessThan(wall.height * 0.7);
    // it is taller than an ordinary course: other stones sit beside it
    const beside = wall.blocks.filter((b) => b !== feature && b.y >= feature.y && b.y < feature.y + feature.height);
    expect(beside.length).toBeGreaterThanOrEqual(4);
    expect(feature.height).toBeGreaterThan(Math.max(...beside.map((b) => b.height)));
  });

  it("never lets stones overlap the feature stone", async () => {
    const { layoutCentredWall } = await import("@/lib/wall/engraved-layout");
    const wall = layoutCentredWall(today, { ...DESKTOP_SCALE, width: 2600 }, { span: 3 });
    const f = wall.blocks.find((b) => b.fame?.crowned)!;
    for (const b of wall.blocks) {
      if (b === f) continue;
      const overlapX = Math.min(b.x + b.width, f.x + f.width) - Math.max(b.x, f.x);
      const overlapY = Math.min(b.y + b.height, f.y + f.height) - Math.max(b.y, f.y);
      expect(overlapX > 1 && overlapY > 1, b.key).toBe(false);
    }
  });

  it("keeps every sentence exactly once", async () => {
    const { layoutCentredWall } = await import("@/lib/wall/engraved-layout");
    const wall = layoutCentredWall(today, { ...DESKTOP_SCALE, width: 2600 });
    expect(wall.blocks.flatMap((b) => (b.sentence ? [b.sentence.id] : [])).sort()).toEqual(today.map((t) => t.id).sort());
  });

  it("caps the centre stone to a phone screen when asked", async () => {
    const { layoutCentredWall } = await import("@/lib/wall/engraved-layout");
    const wall = layoutCentredWall(today, { ...MOBILE_SCALE, width: 1100 }, { span: 2, featureMax: 400 });
    expect(wall.blocks.find((b) => b.fame?.crowned)!.width).toBeLessThanOrEqual(400);
  });
});

describe("the wall's frame", () => {
  it("is a border of uncarved stone: blank top and bottom courses, a blank stone at each end of every course", async () => {
    const { layoutCentredWall } = await import("@/lib/wall/engraved-layout");
    const today = Array.from({ length: 20 }, (_, i) => ({
      id: `t${i}`,
      text: `A sentence for the frame test, number ${i}.`,
      publicNumber: i + 1,
      reactionCount: 20 - i,
    }));
    const wall = layoutCentredWall(today, { ...DESKTOP_SCALE, width: 2600 }, {});
    const rows = [...new Set(wall.blocks.map((b) => b.y))].sort((a, b) => a - b);
    const inRow = (y: number) => wall.blocks.filter((b) => b.y === y && b.height < 900);
    expect(inRow(rows[0]!).every((b) => b.sentence === null)).toBe(true);
    expect(inRow(rows[rows.length - 1]!).every((b) => b.sentence === null)).toBe(true);
    for (const y of rows) {
      const row = wall.blocks.filter((b) => b.y === y).sort((a, b) => a.x - b.x);
      const first = row.find((b) => b.x <= 1);
      const last = row.find((b) => b.x + b.width >= 2599);
      if (first) expect(first.sentence, `left edge of row ${y}`).toBeNull();
      if (last) expect(last.sentence, `right edge of row ${y}`).toBeNull();
    }
  });
});

describe("no empty stones inside the wall", () => {
  it("fills gaps with filler sentences, and leaves a blank stone only at the wall's outer edge", async () => {
    const { layoutCentredWall } = await import("@/lib/wall/engraved-layout");
    const today = Array.from({ length: 23 }, (_, i) => ({
      id: `t${i}`,
      text: i % 3 === 0 ? "Short one." : `A middling sentence number ${i}, written today on the wall.`,
      publicNumber: i + 1,
      reactionCount: 40 - i,
    }));
    const fillers = Array.from({ length: 40 }, (_, i) => ({
      id: `f${i}`,
      text: i % 2 ? "Seize the day." : "The journey of a thousand miles begins with one step.",
      publicNumber: 0,
      reactionCount: 0,
      acclaim: 0.5,
    }));
    for (const width of [1800, 2600, 3400]) {
      const wall = layoutCentredWall(today, { ...DESKTOP_SCALE, width }, { minCourses: 9, fillers });
      for (const b of wall.blocks.filter((x) => x.sentence === null)) {
        // a blank stone belongs to the frame: the wall's outer edge, or a whole blank border course
        const sameRow = wall.blocks.filter((o) => o.y === b.y);
        const borderCourse = sameRow.every((o) => o.sentence === null);
        const atEdge = b.x <= 1 || b.x + b.width >= width - 1;
        expect(atEdge || borderCourse, `blank stone at x=${b.x} in a ${width} wall`).toBe(true);
      }
    }
  });
});

describe("fame decides the place", () => {
  it("puts more answered stones nearer the centre and less answered ones towards the edge", async () => {
    const { layoutCentredWall } = await import("@/lib/wall/engraved-layout");
    const today = Array.from({ length: 40 }, (_, i) => ({
      id: `t${i}`,
      text: `Sentence ${i} for the fame test on the wall.`,
      publicNumber: i + 1,
      reactionCount: 400 - i * 10,
    }));
    const wall = layoutCentredWall(today, { ...DESKTOP_SCALE, width: 2600 }, { span: 3 });
    const centre = { x: 1300, y: wall.height / 2 };
    const dist = (id: string) => {
      const b = wall.blocks.find((x) => x.sentence?.id === id)!;
      return Math.hypot(b.x + b.width / 2 - centre.x, b.y + b.height / 2 - centre.y);
    };
    const topTen = today.slice(1, 11).map((t) => dist(t.id));
    const lastTen = today.slice(-10).map((t) => dist(t.id));
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean(topTen)).toBeLessThan(mean(lastTen));
  });
});

describe("tall stones for the most famous", () => {
  const many = Array.from({ length: 120 }, (_, i) => ({
    id: `s${i}`,
    text: i % 4 === 0 ? `Short ${i}.` : `A sentence on the wall, number ${i}, said today by someone.`,
    publicNumber: i + 1,
    reactionCount: 500 - i * 4,
  }));

  async function wall() {
    const { layoutCentredWall } = await import("@/lib/wall/engraved-layout");
    return layoutCentredWall(many, { ...DESKTOP_SCALE, width: 4200 }, { span: 3, minCourses: 9 });
  }

  it("gives at most ten of the most answered a stone two courses tall", async () => {
    const w = await wall();
    const tall = w.blocks.filter((b) => b.fame?.tall);
    expect(tall.length).toBeGreaterThan(0);
    expect(tall.length).toBeLessThanOrEqual(10);
    const courseHeights = w.blocks.filter((b) => b.sentence && !b.fame?.tall && !b.fame?.crowned).map((b) => b.height);
    const tallest = Math.max(...courseHeights);
    for (const t of tall) expect(t.height).toBeGreaterThan(tallest * 0.9);
  });

  it("never lets any two stones overlap", async () => {
    const w = await wall();
    for (let i = 0; i < w.blocks.length; i += 1) {
      for (let j = i + 1; j < w.blocks.length; j += 1) {
        const a = w.blocks[i]!;
        const b = w.blocks[j]!;
        const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        expect(ox > 2 && oy > 2, `${a.key} overlaps ${b.key}`).toBe(false);
      }
    }
  });

  it("still places every sentence exactly once", async () => {
    const w = await wall();
    const ids = w.blocks.flatMap((b) => (b.sentence ? [b.sentence.id] : []));
    expect(ids.sort()).toEqual(many.map((m) => m.id).sort());
  });

  it("keeps the tall stones near the centre", async () => {
    const w = await wall();
    const centre = { x: w.width / 2, y: w.height / 2 };
    const d = (b: { x: number; y: number; width: number; height: number }) =>
      Math.hypot(b.x + b.width / 2 - centre.x, b.y + b.height / 2 - centre.y);
    const tall = w.blocks.filter((b) => b.fame?.tall).map(d);
    const plain = w.blocks.filter((b) => b.sentence && !b.fame?.tall && !b.fame?.crowned).map(d);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean(tall)).toBeLessThan(mean(plain));
  });
});

describe("rank by the order given (Rising, New)", () => {
  it("puts the first sentence of the order on the centre stone, even if another has more fire", async () => {
    const { layoutCentredWall } = await import("@/lib/wall/engraved-layout");
    const rising = [
      { id: "riser", text: "Rising fast right now.", publicNumber: 9, reactionCount: 3 },
      { id: "old-giant", text: "An old pile of fire.", publicNumber: 1, reactionCount: 500 },
      { id: "c", text: "Another sentence today.", publicNumber: 2, reactionCount: 10 },
    ];
    const wall = layoutCentredWall(rising, { ...DESKTOP_SCALE, width: 2600 }, { rankBy: "order" });
    expect(wall.blocks.find((b) => b.fame?.crowned)?.sentence?.id).toBe("riser");
    const byFire = layoutCentredWall(rising, { ...DESKTOP_SCALE, width: 2600 });
    expect(byFire.blocks.find((b) => b.fame?.crowned)?.sentence?.id).toBe("old-giant");
  });
});

describe("famous words fill their stone", () => {
  it("sets the centre sentence larger than the base feature size when it is short", async () => {
    const { layoutCentredWall, FEATURE_SIZE } = await import("@/lib/wall/engraved-layout");
    const wall = layoutCentredWall(
      [
        { id: "a", text: "Call your mother.", publicNumber: 1, reactionCount: 90 },
        { id: "b", text: "Another sentence here today.", publicNumber: 2, reactionCount: 3 },
      ],
      { ...DESKTOP_SCALE, width: 2600 },
    );
    const crowned = wall.blocks.find((b) => b.fame?.crowned)!;
    expect(crowned.fame!.size).toBeGreaterThan(FEATURE_SIZE);
  });
});

describe("Random: no centre stone", () => {
  it("lays out without a crowned or tall stone and still places every sentence once", async () => {
    const { layoutCentredWall } = await import("@/lib/wall/engraved-layout");
    const many = Array.from({ length: 60 }, (_, i) => ({
      id: `r${i}`,
      text: `A sentence number ${i} on the wall today.`,
      publicNumber: i + 1,
      reactionCount: 100 - i,
    }));
    const wall = layoutCentredWall(many, { ...DESKTOP_SCALE, width: 3000 }, { rankBy: "random", seed: "visit-1" });
    expect(wall.blocks.some((b) => b.fame?.crowned || b.fame?.tall)).toBe(false);
    const ids = wall.blocks.flatMap((b) => (b.sentence ? [b.sentence.id] : []));
    expect(ids.sort()).toEqual(many.map((m) => m.id).sort());
  });
});
