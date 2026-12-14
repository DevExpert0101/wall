/**
 * Lays sentences out as an ancient wall: courses of stone blocks, one sentence
 * per block. Pure and deterministic (seeded by the sentences), so the server and
 * the browser draw the same wall and a test can pin it.
 *
 * Each stone fits its sentence (one, two or three lines), at a size that steps
 * up with how much the crowd answered it (fire and views). Courses are closed
 * with a slight stretch or a blank stone, along wavering hand-drawn joints.
 */

export type WallSentence = {
  id: string;
  text: string;
  publicNumber: number;
  reactionCount: number;
  /** Catalog ID for an inscription from history. */
  historicalId?: string;
  href?: string;
  /** Gilded: today's leader, or a sealed Victor. */
  gilded?: boolean;
  /** Replaces the default "#000004 · 67 🔥" line under the sentence. */
  meta?: string;
  /** Times other people opened this sentence, when known. */
  views?: number;
  /** Who left it, shown small in the stone's corner. Absent means anonymous. */
  author?: string | null;
  /** Fixed acclaim (0..1) for sentences that have no fire or views, like famous words. */
  acclaim?: number;
  /** An open stone that acts as a button (the home wall's "Your sentence here"). */
  onActivate?: () => void;
  /** How the sentence is lettered. */
  style?: LetterStyle;
  /** Thumbs-down count: shown as extra cracks (capped). */
  downCount?: number;
};

/** The lettering a sentence can be cut in. */
export const LETTER_STYLES = ["classic", "italic", "script", "carved", "modern"] as const;
export type LetterStyle = (typeof LETTER_STYLES)[number];

/**
 * How wide each style sets compared with classic Fraunces, at the size it is
 * drawn (handwriting is drawn larger but runs narrower; carved capitals run wide).
 * The layout uses this so every stone still fits its sentence.
 */
export const STYLE_WIDTH: Record<LetterStyle, number> = {
  classic: 1,
  italic: 0.96,
  script: 0.98,
  carved: 1.32,
  modern: 1.02,
};

const styleWidth = (s: WallSentence | null) => (s?.style ? STYLE_WIDTH[s.style] : 1);

/**
 * How much the crowd has answered a sentence, 0..1, relative to the others on
 * the same wall: 🔥 counts three times a view. Log-scaled, so one runaway
 * sentence does not flatten everyone else. The engraving's weight and light
 * follow it (see .engraved-text in globals.css).
 */
/** Fire ×3 plus views at which a sentence reaches full fame (about 200 🔥). An
 * absolute scale: a stone's fame never depends on what else has loaded, so
 * the wall does not re-flow as more pages arrive. */
export const ACCLAIM_FULL = 600;

export function acclaimOf(sentences: WallSentence[]): Map<string, number> {
  const score = (s: WallSentence) => Math.log1p(Math.max(0, s.reactionCount) * 3 + Math.max(0, s.views ?? 0));
  const full = Math.log1p(ACCLAIM_FULL);
  const out = new Map<string, number>();
  for (const s of sentences) {
    const value = s.acclaim ?? score(s) / full;
    out.set(s.id, Math.round(Math.min(1, Math.max(0, value)) * 100) / 100);
  }
  return out;
}

/** Font size per fame step, as a multiple of the wall's base size. */
export const FAME_STEPS = [0.88, 1, 1.14, 1.3, 1.5] as const;

/** Which of the five fame steps an acclaim (0..1) lands on. */
export function fameStep(acclaim: number): number {
  if (acclaim >= 0.8) return 4;
  if (acclaim >= 0.6) return 3;
  if (acclaim >= 0.4) return 2;
  if (acclaim >= 0.2) return 1;
  return 0;
}

/** The one most-answered sentence on the wall, if anyone has answered at all. */
export function crownedOf(sentences: WallSentence[]): string | null {
  let best: WallSentence | null = null;
  let bestScore = 0;
  for (const s of sentences) {
    if (s.acclaim !== undefined) continue;
    const score = Math.max(0, s.reactionCount) * 3 + Math.max(0, s.views ?? 0);
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  return best?.id ?? null;
}

export type Fame = {
  acclaim: number;
  step: number;
  /** font size multiple for this step */
  size: number;
  /** the single most-answered sentence: crowned in sunlight or moonlight */
  crowned: boolean;
  /** one of the few most-answered sentences given a stone two courses tall */
  tall?: boolean;
};

export type WallScale = {
  /** viewBox width */
  width: number;
  fontSize: number;
  lineHeight: number;
  /** average glyph advance as a fraction of fontSize (Fraunces ≈ 0.5) */
  glyph: number;
  padX: number;
  padY: number;
  metaHeight: number;
  joint: number;
  minBlock: number;
  maxBlock: number;
  /** extra width per character before a course is justified */
  perChar: number;
  baseBlock: number;
  /** a course filled less than this (fraction of width) gets blank stones */
  blankBelow: number;
  /** how far sentence stones may grow to close a course before a blank stone fills it */
  maxStretch: number;
  /** average advance of one footer character: the small sans number line, the italic author */
  metaGlyph: number;
  authorGlyph: number;
};

export const DESKTOP_SCALE: WallScale = {
  width: 1200,
  fontSize: 21,
  lineHeight: 28,
  glyph: 0.52,
  padX: 26,
  padY: 22,
  metaHeight: 26,
  joint: 5,
  minBlock: 190,
  maxBlock: 560,
  perChar: 3.6,
  baseBlock: 150,
  blankBelow: 0.82,
  maxStretch: 1.12,
  metaGlyph: 7.6,
  authorGlyph: 7.4,
};

/** The home wall you drag and zoom: wider than any screen, drawn 1 unit = 1px at 100%. */
export const EXPLORE_WIDE: WallScale = {
  width: 2600,
  fontSize: 21,
  lineHeight: 28,
  glyph: 0.52,
  padX: 26,
  padY: 22,
  metaHeight: 26,
  joint: 5,
  minBlock: 190,
  maxBlock: 560,
  perChar: 3.6,
  baseBlock: 150,
  blankBelow: 0.82,
  maxStretch: 1.12,
  metaGlyph: 7.6,
  authorGlyph: 7.4,
};

/** The same, for phones: a narrower wall with a slightly smaller hand. */
export const EXPLORE_NARROW: WallScale = {
  width: 1100,
  fontSize: 19,
  lineHeight: 25,
  glyph: 0.52,
  padX: 20,
  padY: 18,
  metaHeight: 22,
  joint: 4,
  minBlock: 170,
  maxBlock: 460,
  perChar: 3,
  baseBlock: 130,
  blankBelow: 0.82,
  maxStretch: 1.12,
  metaGlyph: 6.8,
  authorGlyph: 6.6,
};

export const MOBILE_SCALE: WallScale = {
  width: 420,
  fontSize: 18,
  lineHeight: 24,
  glyph: 0.52,
  padX: 18,
  padY: 16,
  metaHeight: 22,
  joint: 4,
  minBlock: 150,
  maxBlock: 420,
  perChar: 2.6,
  baseBlock: 120,
  blankBelow: 0.5,
  maxStretch: 1.6,
  metaGlyph: 6.8,
  authorGlyph: 6.6,
};

export type WallBlock = {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** jittered outline, already inset by half a joint */
  points: [number, number][];
  /** text box inside the stone */
  text: { x: number; y: number; width: number; height: number };
  sentence: WallSentence | null;
  /** 0..1, varies the stone's tone */
  tone: number;
  /** how the crowd answered the sentence; null for blank stones */
  fame: Fame | null;
};

export type WallLayout = {
  width: number;
  height: number;
  blocks: WallBlock[];
};

/** Small deterministic PRNG (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function graphemes(text: string): number {
  return Array.from(text).length;
}

/** Lines a sentence needs at a given inner width, wrapping on words. */
export function wrapLines(text: string, innerWidth: number, scale: WallScale, size = 1, width = 1): number {
  const advance = scale.fontSize * size * scale.glyph * width;
  const capacity = Math.max(4, Math.floor(innerWidth / advance));
  let lines = 1;
  let used = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const len = graphemes(word);
    if (used === 0) {
      used = Math.min(len, capacity);
      lines += Math.floor(Math.max(0, len - 1) / capacity);
      continue;
    }
    if (used + 1 + len <= capacity) {
      used += 1 + len;
    } else {
      lines += 1;
      used = Math.min(len, capacity);
      lines += Math.floor(Math.max(0, len - 1) / capacity);
    }
  }
  return lines;
}

/** The largest font size (relative to the scale) at which a sentence fills a stone's text box with padding. */
export function fitSize(sentence: WallSentence, width: number, height: number, scale: WallScale, min: number, max = 6): number {
  const w = width * 0.95;
  const h = Math.max(0, height - scale.metaHeight) * 0.92;
  const sw = styleWidth(sentence);
  const longest = Math.max(1, ...sentence.text.split(/\s+/).map((word) => graphemes(word)));
  const fits = (size: number) => {
    const advance = scale.fontSize * size * scale.glyph * sw;
    if (longest * advance > w) return false; // never break inside a word
    return wrapLines(sentence.text, w, scale, size, sw) * scale.lineHeight * size <= h;
  };
  let best = min;
  for (let size = min; size <= max; size += 0.05) {
    if (fits(size)) best = size;
    else if (size > best + 0.3) break;
  }
  return Math.round(best * 100) / 100;
}

/** Lines a sentence wants: short ones one line, then two, then three. */
export function targetLines(text: string): number {
  const n = graphemes(text);
  if (n <= 34) return 1;
  if (n <= 92) return 2;
  return 3;
}

/** The stone a sentence fits: wide enough for its text in `targetLines` lines. */
function desiredWidth(sentence: WallSentence | null, scale: WallScale, r: () => number, size = 1): number {
  if (!sentence) return scale.minBlock * (0.8 + r() * 0.6);
  const lines = targetLines(sentence.text);
  const perLine = Math.ceil(graphemes(sentence.text) / lines);
  const text = perLine * scale.fontSize * size * scale.glyph * 1.14 * styleWidth(sentence);
  // the footer (number and 🔥, or the source, then the author) must fit too
  const meta = sentence.meta ?? `#000000 · ${sentence.reactionCount} 🔥`;
  const author = sentence.author ? `— ${sentence.author}` : "Anonymous";
  const footer = graphemes(meta) * scale.metaGlyph + graphemes(author) * scale.authorGlyph + 16;
  const raw = Math.max(text, footer) + scale.padX * 2 + scale.joint;
  return Math.min(scale.maxBlock, Math.max(scale.minBlock, raw));
}

/** A hand-drawn horizontal joint: one gently wavering line across the wall. */
type Joint = (x: number) => number;

function wavyJoint(y: number, amplitude: number, r: () => number): Joint {
  const a1 = amplitude * (0.5 + r() * 0.5);
  const a2 = amplitude * 0.35 * r();
  const p1 = r() * Math.PI * 2;
  const p2 = r() * Math.PI * 2;
  const f1 = (Math.PI * 2) / (380 + r() * 260);
  const f2 = (Math.PI * 2) / (120 + r() * 90);
  return (x) => y + a1 * Math.sin(x * f1 + p1) + a2 * Math.sin(x * f2 + p2);
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * A stone between two wavy course joints and two slightly bowed vertical
 * joints, inset by half a joint so neighbours share the exact same line.
 */
function stoneOutline(
  x0: number,
  x1: number,
  top: Joint,
  bottom: Joint,
  bowLeft: number,
  bowRight: number,
  joint: number,
): [number, number][] {
  const g = joint / 2;
  // hand-cut: every stone's edge wanders a little and its corners are chipped,
  // seeded by where it sits so a stone never changes shape between renders
  const rr = rng(hash(`${Math.round(x0)}:${Math.round(x1)}:${Math.round(top(x0))}`));
  const wobble = () => (rr() - 0.5) * joint * 0.9;
  const chip = () => joint * (0.6 + rr() * 1.6);
  const pts: [number, number][] = [];
  const steps = Math.max(3, Math.round((x1 - x0) / 22));
  const ya = (x: number) => top(x) + g;
  const yb = (x: number) => bottom(x) - g;
  const side = (x: number, bow: number, t: number, sign: number) => x + bow * Math.sin(Math.PI * t) + sign * g;
  const left = x0 + g;
  const right = x1 - g;
  const [c1, c2, c3, c4] = [chip(), chip(), chip(), chip()];
  // top edge, left to right, corners chipped
  pts.push([left + c1, ya(left + c1)]);
  for (let i = 1; i < steps; i += 1) {
    const x = left + ((right - left) * i) / steps;
    pts.push([x, ya(x) + wobble() * 0.6]);
  }
  pts.push([right - c2, ya(right - c2)]);
  pts.push([right, ya(right) + c2 * 0.8]);
  // right side, down
  const sideSteps = 8;
  for (let i = 1; i < sideSteps; i += 1) {
    const t = i / sideSteps;
    const y = ya(x1) + (yb(x1) - ya(x1)) * t;
    pts.push([side(x1, bowRight, t, -1) + wobble() * 0.5, y]);
  }
  pts.push([right, yb(right) - c3 * 0.8]);
  pts.push([right - c3, yb(right - c3)]);
  // bottom edge, right to left
  for (let i = steps - 1; i > 0; i -= 1) {
    const x = left + ((right - left) * i) / steps;
    pts.push([x, yb(x) + wobble() * 0.6]);
  }
  pts.push([left + c4, yb(left + c4)]);
  pts.push([left, yb(left) - c4 * 0.8]);
  // left side, up
  for (let i = sideSteps - 1; i > 0; i -= 1) {
    const t = i / sideSteps;
    const y = ya(x0) + (yb(x0) - ya(x0)) * t;
    pts.push([side(x0, bowLeft, t, 1) + wobble() * 0.5, y]);
  }
  pts.push([left, ya(left) + c1 * 0.8]);
  return pts.map(([px, py]) => [round(px), round(py)]);
}

/**
 * Lay out sentences as courses of stone. `minCourses` pads the wall with blank
 * stones so even a quiet day reads as a wall, not a list.
 */
export function layoutEngravedWall(
  sentences: WallSentence[],
  scale: WallScale = DESKTOP_SCALE,
  options: { minCourses?: number; seed?: string } = {},
): WallLayout {
  // a fixed seed keeps the stones already drawn in place when more are appended
  const seed = hash(options.seed ?? (sentences.map((s) => s.id).join("|") || "empty-wall"));
  const r = rng(seed);
  const acclaim = acclaimOf(sentences);
  const crowned = crownedOf(sentences);
  const fameOf = (s: WallSentence): Fame => {
    const a = acclaim.get(s.id) ?? 0;
    const step = s.id === crowned ? FAME_STEPS.length - 1 : fameStep(a);
    return { acclaim: a, step, size: FAME_STEPS[step]!, crowned: s.id === crowned };
  };
  const sizeOf = (s: WallSentence | null) => (s ? fameOf(s).size : 1);
  const queue: (WallSentence | null)[] = [...sentences];
  const courses: { cells: (WallSentence | null)[]; widths: number[] }[] = [];

  // a sentence stone may grow a little to close a course; past that, a blank
  // stone fills the gap, so every sentence keeps a stone that fits it
  const maxStretch = scale.maxStretch;
  while (queue.length > 0) {
    const cells: (WallSentence | null)[] = [];
    const widths: number[] = [];
    let used = 0;
    while (queue.length > 0) {
      const next = queue[0]!;
      const want = desiredWidth(next, scale, r, sizeOf(next));
      if (cells.length > 0 && used + want > scale.width) break;
      queue.shift();
      cells.push(next);
      widths.push(Math.min(want, scale.width));
      used += Math.min(want, scale.width);
    }
    const gap = scale.width - used;
    if (gap > 0 && used * maxStretch < scale.width) {
      const blank = Math.max(gap, scale.minBlock * 0.6);
      const at = Math.floor(r() * (cells.length + 1));
      cells.splice(at, 0, null);
      widths.splice(at, 0, blank);
    }
    courses.push({ cells, widths });
  }

  while (courses.length < (options.minCourses ?? 0)) {
    const cells: (WallSentence | null)[] = [];
    const widths: number[] = [];
    let used = 0;
    while (used < scale.width) {
      const want = desiredWidth(null, scale, r);
      cells.push(null);
      widths.push(want);
      used += want;
    }
    courses.push({ cells, widths });
  }

  // course heights first, then one wavy joint line per boundary
  const amplitude = scale.joint * 0.45;
  const rows = courses.map((course) => {
    const total = course.widths.reduce((sum, w) => sum + w, 0);
    const k = scale.width / total;
    const widths = course.widths.map((w) => w * k);
    // a course is as tall as its tallest engraving: lines x that sentence's size
    const textHeights = course.cells.map((cell, i) =>
      cell
        ? wrapLines(cell.text, widths[i]! - scale.padX * 2 - scale.joint, scale, sizeOf(cell), styleWidth(cell)) *
          scale.lineHeight *
          sizeOf(cell)
        : scale.lineHeight,
    );
    const textHeight = Math.max(scale.lineHeight, ...textHeights);
    const hasText = course.cells.some(Boolean);
    const height = hasText
      ? scale.padY * 2 + textHeight + scale.metaHeight + scale.joint + amplitude * 2
      : scale.lineHeight * 2 + scale.padY * 2;
    return { course, widths, height };
  });
  const joints: Joint[] = [];
  let edge = 0;
  joints.push(() => 0 + amplitude);
  for (const row of rows) {
    edge += row.height;
    joints.push(wavyJoint(edge, amplitude, r));
  }
  const totalHeight = edge;
  joints[joints.length - 1] = () => totalHeight - amplitude;

  const blocks: WallBlock[] = [];
  let y = 0;
  rows.forEach(({ course, widths, height }, row) => {
    const top = joints[row]!;
    const bottom = joints[row + 1]!;
    const bows = widths.map(() => (r() - 0.5) * scale.joint * 0.9);
    let x = 0;
    course.cells.forEach((cell, i) => {
      const w = widths[i]!;
      const bowLeft = i === 0 ? 0 : bows[i - 1]!;
      const bowRight = i === widths.length - 1 ? 0 : bows[i]!;
      const textTop = Math.max(top(x), top(x + w)) + scale.joint / 2 + scale.padY;
      const textBottom = Math.min(bottom(x), bottom(x + w)) - scale.joint / 2 - scale.padY;
      blocks.push({
        key: cell ? cell.id : `blank-${row}-${i}`,
        x: round(x),
        y: round(y),
        width: round(w),
        height: round(height),
        points: stoneOutline(x, x + w, top, bottom, bowLeft, bowRight, scale.joint),
        text: {
          x: round(x + scale.joint / 2 + scale.padX + Math.abs(bowLeft)),
          y: round(textTop),
          width: round(w - scale.joint - scale.padX * 2 - Math.abs(bowLeft) - Math.abs(bowRight)),
          height: round(Math.max(scale.lineHeight + scale.metaHeight, textBottom - textTop)),
        },
        sentence: cell,
        tone: r(),
        fame: cell ? fameOf(cell) : null,
      });
      x += w;
    });
    y += height;
  });

  return { width: scale.width, height: round(totalHeight), blocks };
}

/** How much larger than the top fame step the centre stone is lettered. */
export const FEATURE_SIZE = 1.9;

type Segment = { x: number; width: number; cells: (WallSentence | null)[]; widths: number[]; tall?: Set<string> };

/** Font size of a tall stone (two courses), between the top fame step and the centre stone. */
export const TALL_SIZE = 1.62;
/** At most this many tall stones on a wall. */
export const TALL_MAX = 10;

/**
 * The home wall, built from the middle: the most answered sentence gets a
 * feature stone spanning several courses at the exact centre; the courses on
 * either side of it are filled first (with the next most important stones),
 * then whole courses are added alternately above and below. So fame falls
 * away from the centre in every direction, and the wall grows outwards.
 */
export function layoutCentredWall(
  sentences: WallSentence[],
  scale: WallScale,
  options: {
    seed?: string;
    minCourses?: number;
    span?: number;
    featureMax?: number;
    featureId?: string;
    /** sentences that fill any space a blank stone would take (e.g. famous words) */
    fillers?: WallSentence[];
    /** a stone that belongs on the wall's edge (e.g. "Your sentence here"): it takes the
     * outer-edge place of the course beside the centre stone */
    edgeSentence?: WallSentence | null;
    /** how many of the most answered sentences get a two-course stone (at most 10) */
    tallMax?: number;
    /** "acclaim": the most answered sit at the centre (default). "order": the order given
     * does (e.g. Rising or New); the first sentence takes the centre stone. */
    rankBy?: "acclaim" | "order" | "random";
  } = {},
): WallLayout {
  const r = rng(hash(options.seed ?? "centre"));
  const span = Math.max(1, options.span ?? 3);
  const acclaim = acclaimOf(sentences);
  const byOrder = options.rankBy === "order";
  // Random shuffles the inscriptions across the wall.
  const byChance = options.rankBy === "random";
  const chance = (id: string) => hash(`${options.seed ?? "centre"}:${id}`) / 4294967296;
  const position = new Map(sentences.map((s, i) => [s.id, i]));
  const crowned = byOrder ? (sentences.find((s) => s.acclaim === undefined)?.id ?? null) : crownedOf(sentences);
  const featureSentence = (options.featureId ? sentences.find((s) => s.id === options.featureId) : undefined) ??
    (byChance ? null : (sentences.find((s) => s.id === crowned) ?? sentences[0] ?? null));
  // the next most answered sentences (only real ones, with an answer) get tall stones
  const ranked = sentences
    .filter((s) => s !== featureSentence && s.acclaim === undefined && (byOrder || (acclaim.get(s.id) ?? 0) > 0))
    .sort((a, b) =>
      byOrder ? position.get(a.id)! - position.get(b.id)! : (acclaim.get(b.id) ?? 0) - (acclaim.get(a.id) ?? 0),
    );
  const tallCount = byChance ? 0 : Math.min(options.tallMax ?? TALL_MAX, TALL_MAX, Math.ceil(ranked.length * 0.12));
  const tallSet = new Set(ranked.slice(0, tallCount).map((s) => s.id));
  const fameOf = (s: WallSentence): Fame => {
    const a = acclaim.get(s.id) ?? 0;
    if (featureSentence && s.id === featureSentence.id) {
      return { acclaim: Math.max(a, 1), step: FAME_STEPS.length - 1, size: FEATURE_SIZE, crowned: true };
    }
    if (tallSet.has(s.id)) return { acclaim: a, step: FAME_STEPS.length - 1, size: TALL_SIZE, crowned: false, tall: true };
    const step = fameStep(a);
    return { acclaim: a, step, size: FAME_STEPS[step]!, crowned: false };
  };
  const sizeOf = (s: WallSentence | null) => (s ? fameOf(s).size : 1);
  const queue: WallSentence[] = sentences.filter((s) => s !== featureSentence);
  // Random: today's sentences and famous words alike, shuffled across the whole wall
  if (byChance) queue.sort((a, b) => chance(a.id) - chance(b.id));
  const fillers: WallSentence[] = [...(options.fillers ?? [])];
  let edgeSentence: WallSentence | null = options.edgeSentence ?? null;

  /** The filler whose stone best fits a gap (no wider than it, as wide as possible). */
  const takeFiller = (gap: number): WallSentence | null => {
    let best = -1;
    let bestWidth = 0;
    for (let i = 0; i < Math.min(fillers.length, 24); i += 1) {
      const w = desiredWidth(fillers[i]!, scale, r, sizeOf(fillers[i]!));
      if (w <= gap * 1.15 && w > bestWidth) {
        best = i;
        bestWidth = w;
      }
    }
    if (best < 0 && fillers.length > 0 && gap >= scale.minBlock) best = 0;
    return best >= 0 ? fillers.splice(best, 1)[0]! : null;
  };

  // a course holds at most one tall stone, so they scatter instead of lining up
  let tallBudget = 0;
  const fillSegment = (x: number, width: number, padding = false, allowTall = false): Segment => {
    const cells: (WallSentence | null)[] = [];
    const widths: number[] = [];
    const tall = new Set<string>();
    let used = 0;
    // padding courses are the wall's blank frame: no words on them
    if (padding) {
      const pieces = Math.max(1, Math.round(width / (scale.minBlock * 1.6)));
      for (let i = 0; i < pieces; i += 1) {
        cells.push(null);
        widths.push((width / pieces) * (0.8 + r() * 0.4));
      }
      return { x, width, cells, widths, tall };
    }
    // the wall's own sentences first; filler words only where a stone would be blank.
    // Courses that cannot host a tall stone pass over the tall ones for later.
    const nextIndex = (from: WallSentence[]) =>
      (allowTall && tallBudget > 0) || from !== queue ? 0 : from.findIndex((s) => !tallSet.has(s.id));
    const source = () => {
      if (queue.length > 0 && nextIndex(queue) >= 0) return queue;
      return cells.length === 0 ? fillers : null;
    };
    for (let from = source(); from && from.length > 0; from = source()) {
      const at = nextIndex(from);
      if (at < 0) break;
      const next = from[at]!;
      const isTall = allowTall && tallBudget > 0 && from === queue && tallSet.has(next.id);
      if (isTall) tallBudget -= 1;
      // a tall stone has two courses of height, so it sets its words narrower
      const want = Math.min(width, desiredWidth(next, scale, r, sizeOf(next)) * (isTall ? 0.72 : 1));
      if (cells.length > 0 && used + want > width) break;
      from.splice(at, 1);
      cells.push(next);
      widths.push(want);
      if (isTall) tall.add(next.id);
      used += want;
    }
    // close the course: cut another stone for a filler sentence; if none fits,
    // stretch the neighbours instead. An empty stone is only allowed where the
    // course meets the wall's outer edge, and it goes at that edge.
    let gap = width - used;
    const atLeft = x <= 0.5;
    const atRight = x + width >= scale.width - 0.5;
    while (gap > 0 && used * scale.maxStretch < width) {
      const filler = takeFiller(gap);
      if (filler) {
        const at = Math.floor(r() * (cells.length + 1));
        const w = Math.min(gap, desiredWidth(filler, scale, r, sizeOf(filler)));
        cells.splice(at, 0, filler);
        widths.splice(at, 0, w);
        used += w;
        gap = width - used;
        continue;
      }
      if ((atLeft || atRight) && gap >= scale.minBlock * 0.6) {
        const left = atLeft && (!atRight || r() < 0.5);
        if (left) {
          cells.unshift(null);
          widths.unshift(gap);
        } else {
          cells.push(null);
          widths.push(gap);
        }
      }
      // otherwise the course's stones stretch to close the gap
      break;
    }
    if (cells.length === 0) {
      const pieces = width > scale.minBlock * 2.4 ? 2 : 1;
      for (let i = 0; i < pieces; i += 1) {
        cells.push(null);
        widths.push(width / pieces);
      }
    }
    // the wall's outer edge is uncarved stone: a blank stone ends every course there
    const edgeStone = () => scale.minBlock * (0.55 + r() * 0.5);
    if (atLeft && edgeSentence) {
      // the stone that belongs on the edge takes this course's outer place
      cells.unshift(edgeSentence);
      widths.unshift(desiredWidth(edgeSentence, scale, r, sizeOf(edgeSentence)));
      edgeSentence = null;
    } else if (atLeft && cells[0] !== null) {
      cells.unshift(null);
      widths.unshift(edgeStone());
    }
    if (atRight && cells[cells.length - 1] !== null) {
      cells.push(null);
      widths.push(edgeStone());
    }
    return { x, width, cells, widths, tall };
  };

  // the feature stone: wide enough for its sentence in about three lines, big
  const featureText = featureSentence?.text ?? "";
  const featureSize = featureSentence ? FEATURE_SIZE : 1;
  const perLine = Math.ceil(graphemes(featureText) / Math.max(1, Math.min(3, targetLines(featureText) + 1)));
  const fit = perLine * scale.fontSize * featureSize * scale.glyph * 1.14 + scale.padX * 2 + scale.joint;
  const narrowWall = scale.width < 1400;
  // on a phone the centre stone must fit the screen; it grows taller instead
  const cap = Math.min(scale.width * (narrowWall ? 0.92 : 0.42), options.featureMax ?? Infinity);
  const featureWidth = featureSentence
    ? Math.round(Math.min(cap, Math.max(Math.min(cap, scale.width * (narrowWall ? 0.7 : 0.24)), fit)))
    : 0;
  const fx0 = Math.round((scale.width - featureWidth) / 2);
  const fx1 = fx0 + featureWidth;

  // rows beside the feature first, then whole rows alternately above and below
  type Row = { segments: Segment[]; band: boolean };
  type Tall = { cell: WallSentence; x: number; width: number; host: Row; partner: Row | null };
  const talls: Tall[] = [];
  const pending: Record<"up" | "down", Tall[]> = { up: [], down: [] };
  const band: Row[] = [];
  for (let i = 0; i < (featureSentence ? span : 0); i += 1) {
    const segments: Segment[] = [];
    if (fx0 > 40) segments.push(fillSegment(0, fx0));
    if (scale.width - fx1 > 40) segments.push(fillSegment(fx1, scale.width - fx1));
    band.push({ segments, band: true });
  }
  const above: Row[] = [];
  const below: Row[] = [];
  let up = true;
  const minRows = Math.max(0, (options.minCourses ?? 0) - band.length);
  // fame decides the place within a course (defined below, used as each course is made)
  const priority = (cell: WallSentence | null): number => {
    if (!cell) return -2;
    if (cell.acclaim !== undefined) return byChance ? chance(cell.id) : -1; // fixed-acclaim filler words drift outwards
    if (byChance) return chance(cell.id);
    if (byOrder) return 1 - (position.get(cell.id) ?? sentences.length) / Math.max(1, sentences.length);
    return acclaim.get(cell.id) ?? 0;
  };
  const arrangeSeg = (seg: Segment, towards: "centre" | "right" | "left") => {
    let start = 0;
    let end = seg.cells.length;
    while (start < end && (seg.cells[start] === null || seg.cells[start]?.onActivate)) start += 1;
    while (end > start && seg.cells[end - 1] === null) end -= 1;
    const inner = seg.cells.slice(start, end).map((cell, i) => ({ cell, width: seg.widths[start + i]! }));
    if (inner.length < 2) return;
    const order = [...inner].sort((a, b) => priority(b.cell) - priority(a.cell));
    const n = inner.length;
    const slots = Array.from({ length: n }, (_, i) => i).sort((a, b) => {
      if (towards === "right") return b - a;
      if (towards === "left") return a - b;
      return Math.abs(a - (n - 1) / 2) - Math.abs(b - (n - 1) / 2) || a - b;
    });
    const placedCells = new Array<(typeof inner)[number]>(n);
    slots.forEach((slot, rank) => {
      placedCells[slot] = order[rank]!;
    });
    placedCells.forEach((item, i) => {
      seg.cells[start + i] = item.cell;
      seg.widths[start + i] = item.width;
    });
  };
  const makeRow = (dir: "up" | "down"): Row => {
    // a tall stone from the previous course this way reaches into this one: build around it
    const reserved = [...pending[dir]].sort((a, b) => a.x - b.x);
    tallBudget = reserved.length === 0 ? 2 : 0;
    const padding = queue.length === 0;
    const intervals: { x: number; width: number }[] = [];
    let cursor = 0;
    for (const t of reserved) {
      if (t.x - cursor > 20) intervals.push({ x: cursor, width: t.x - cursor });
      cursor = t.x + t.width;
    }
    if (scale.width - cursor > 20) intervals.push({ x: cursor, width: scale.width - cursor });
    const segments = intervals.map((iv) => fillSegment(iv.x, iv.width, padding && reserved.length === 0, !padding));
    const row: Row = { segments, band: false };
    for (const t of reserved) t.partner = row;
    // counter-clockwise from the east: above the centre the course runs right
    // to left, below it left to right; courses ring outwards alternately. Each
    // course keeps the sentences it was given, so later pages only add courses.
    segments.forEach((seg) => arrangeSeg(seg, dir === "up" ? "right" : "left"));
    // the tall stone of this course sits a little off-centre, left or right by chance
    for (const seg of segments) {
      if (!seg.tall || seg.tall.size === 0) continue;
      const inner = seg.cells.map((c, i) => (c && !c.onActivate ? i : -1)).filter((i) => i >= 0);
      if (inner.length < 3) continue;
      const mid = Math.floor(inner.length / 2);
      let side = r() < 0.5 ? -1 : 1;
      [...seg.tall].forEach((id, n) => {
        const at = seg.cells.findIndex((c) => c?.id === id);
        if (at < 0) return;
        // the first goes 1-3 stones off centre, the second 2-3 the other way:
        // never side by side, with room between them for the course above
        const reach = n === 0 ? 1 + Math.floor(r() * 3) : 2 + Math.floor(r() * 2);
        const to = inner[Math.min(inner.length - 1, Math.max(0, mid + side * reach))]!;
        [seg.cells[at], seg.cells[to]] = [seg.cells[to]!, seg.cells[at]!];
        [seg.widths[at], seg.widths[to]] = [seg.widths[to]!, seg.widths[at]!];
        side = -side; // the next tall stone of this course goes the other way
      });
    }
    // tall stones starting in this course reserve their place in the next course this way
    pending[dir] = [];
    for (const seg of segments) {
      if (!seg.tall || seg.tall.size === 0) continue;
      const total = seg.widths.reduce((a, w) => a + w, 0) || 1;
      let x = seg.x;
      seg.cells.forEach((cell, i) => {
        const w = (seg.widths[i]! * seg.width) / total;
        if (cell && seg.tall!.has(cell.id)) {
          const t: Tall = { cell, x, width: w, host: row, partner: null };
          talls.push(t);
          pending[dir].push(t);
        }
        x += w;
      });
    }
    return row;
  };
  while (
    queue.length > 0 ||
    pending.up.length > 0 ||
    pending.down.length > 0 ||
    above.length + below.length < minRows
  ) {
    const dir = up ? "up" : "down";
    (up ? above : below).push(makeRow(dir));
    up = !up;
  }
  // beside the feature stone, the most answered sit right against it
  for (const row of band) {
    row.segments.forEach((seg) => arrangeSeg(seg, seg.x === 0 ? "right" : "left"));
  }

  // a blank course above and below the written part frames the wall
  above.push({ segments: [fillSegment(0, scale.width, true)], band: false });
  below.push({ segments: [fillSegment(0, scale.width, true)], band: false });
  const rows: Row[] = [...above.reverse(), ...band, ...below];
  const bandStart = above.length;


  // heights: each row as tall as its tallest engraving; the band shares the feature's height
  const naturalHeight = (row: Row) => {
    let tallest = 0;
    let any = false;
    for (const seg of row.segments) {
      const total = seg.widths.reduce((a, w) => a + w, 0) || 1;
      seg.cells.forEach((cell, i) => {
        if (!cell) return;
        any = true;
        if (seg.tall?.has(cell.id)) return; // a tall stone shares two courses' height
        const w = (seg.widths[i]! * seg.width) / total;
        const size = sizeOf(cell);
        tallest = Math.max(
          tallest,
          wrapLines(cell.text, w - scale.padX * 2 - scale.joint, scale, size, styleWidth(cell)) * scale.lineHeight * size,
        );
      });
    }
    return any
      ? scale.padY * 2 + Math.max(scale.lineHeight, tallest) + scale.metaHeight + scale.joint + scale.joint * 0.9
      : scale.lineHeight * 2 + scale.padY * 2;
  };
  const heights = rows.map(naturalHeight);
  if (featureSentence && band.length > 0) {
    const lines = wrapLines(featureText, featureWidth - scale.padX * 2 - scale.joint, scale, featureSize);
    const need = scale.padY * 2.5 + lines * scale.lineHeight * featureSize + scale.metaHeight + scale.joint * 2;
    const have = heights.slice(bandStart, bandStart + band.length).reduce((a, h) => a + h, 0);
    if (need > have) {
      const extra = (need - have) / band.length;
      for (let i = bandStart; i < bandStart + band.length; i += 1) heights[i] = heights[i]! + extra;
    }
  }

  // each tall stone's two courses together must hold its words
  for (const t of talls) {
    if (!t.partner) continue;
    const a = rows.indexOf(t.host);
    const b = rows.indexOf(t.partner);
    const lines = wrapLines(t.cell.text, t.width - scale.padX * 2 - scale.joint, scale, TALL_SIZE, styleWidth(t.cell));
    const need = scale.padY * 2.2 + lines * scale.lineHeight * TALL_SIZE + scale.metaHeight + scale.joint * 2;
    const have = heights[a]! + heights[b]!;
    if (need > have) {
      heights[a] = heights[a]! + (need - have) / 2;
      heights[b] = heights[b]! + (need - have) / 2;
    }
  }

  // joints: one wavering line per boundary; the wall's top and bottom are straight
  const amplitude = scale.joint * 0.45;
  const joints: Joint[] = [() => amplitude];
  let edge = 0;
  for (const h of heights) {
    edge += h;
    joints.push(wavyJoint(edge, amplitude, r));
  }
  const totalHeight = edge;
  joints[joints.length - 1] = () => totalHeight - amplitude;

  const blocks: WallBlock[] = [];
  let y = 0;
  rows.forEach((row, ri) => {
    const top = joints[ri]!;
    const bottom = joints[ri + 1]!;
    const height = heights[ri]!;
    row.segments.forEach((seg, si) => {
      const total = seg.widths.reduce((a, w) => a + w, 0) || 1;
      const widths = seg.widths.map((w) => (w * seg.width) / total);
      // bowed vertical joints, kept straight where a course meets the feature stone
      const bows = widths.map((_, i) => {
        const atFeature = row.band && ((si === 0 && i === widths.length - 1) || (si > 0 && i === 0));
        return atFeature ? 0 : (r() - 0.5) * scale.joint * 0.9;
      });
      let x = seg.x;
      seg.cells.forEach((cell, i) => {
        const w = widths[i]!;
        if (cell && seg.tall?.has(cell.id)) {
          x += w; // drawn below, across two courses
          return;
        }
        const bowLeft = i === 0 ? 0 : bows[i - 1]!;
        const bowRight = i === widths.length - 1 ? 0 : bows[i]!;
        const textTop = Math.max(top(x), top(x + w)) + scale.joint / 2 + scale.padY;
        const textBottom = Math.min(bottom(x), bottom(x + w)) - scale.joint / 2 - scale.padY;
        blocks.push({
          key: cell ? cell.id : `blank-${ri}-${si}-${i}`,
          x: round(x),
          y: round(y),
          width: round(w),
          height: round(height),
          points: stoneOutline(x, x + w, top, bottom, bowLeft, bowRight, scale.joint),
          text: {
            x: round(x + scale.joint / 2 + scale.padX + Math.abs(bowLeft)),
            y: round(textTop),
            width: round(w - scale.joint - scale.padX * 2 - Math.abs(bowLeft) - Math.abs(bowRight)),
            height: round(Math.max(scale.lineHeight + scale.metaHeight, textBottom - textTop)),
          },
          sentence: cell,
          tone: r(),
          fame: cell ? fameOf(cell) : null,
        });
        x += w;
      });
    });
    y += height;
  });

  for (const t of talls) {
    if (!t.partner) continue;
    const a = rows.indexOf(t.host);
    const b = rows.indexOf(t.partner);
    const first = Math.min(a, b);
    const last = Math.max(a, b);
    const top = joints[first]!;
    const bottom = joints[last + 1]!;
    const ty = heights.slice(0, first).reduce((acc, h) => acc + h, 0);
    const th = heights[first]! + heights[last]!;
    const x0 = t.x;
    const x1 = t.x + t.width;
    const textTop = Math.max(top(x0), top(x1)) + scale.joint / 2 + scale.padY * 1.1;
    const textBottom = Math.min(bottom(x0), bottom(x1)) - scale.joint / 2 - scale.padY * 1.1;
    blocks.push({
      key: t.cell.id,
      x: round(x0),
      y: round(ty),
      width: round(t.width),
      height: round(th),
      points: stoneOutline(x0, x1, top, bottom, 0, 0, scale.joint),
      text: {
        x: round(x0 + scale.joint / 2 + scale.padX * 1.2),
        y: round(textTop),
        width: round(t.width - scale.joint - scale.padX * 2.4),
        height: round(textBottom - textTop),
      },
      sentence: t.cell,
      tone: r(),
      fame: fameOf(t.cell),
    });
  }

  if (featureSentence && band.length > 0) {
    const top = joints[bandStart]!;
    const bottom = joints[bandStart + band.length]!;
    const fy = heights.slice(0, bandStart).reduce((a, h) => a + h, 0);
    const fh = heights.slice(bandStart, bandStart + band.length).reduce((a, h) => a + h, 0);
    const textTop = Math.max(top(fx0), top(fx1)) + scale.joint / 2 + scale.padY * 1.25;
    const textBottom = Math.min(bottom(fx0), bottom(fx1)) - scale.joint / 2 - scale.padY * 1.25;
    blocks.push({
      key: featureSentence.id,
      x: fx0,
      y: round(fy),
      width: featureWidth,
      height: round(fh),
      points: stoneOutline(fx0, fx1, top, bottom, 0, 0, scale.joint),
      text: {
        x: round(fx0 + scale.joint / 2 + scale.padX * 1.4),
        y: round(textTop),
        width: round(featureWidth - scale.joint - scale.padX * 2.8),
        height: round(textBottom - textTop),
      },
      sentence: featureSentence,
      tone: r(),
      fame: fameOf(featureSentence),
    });
  }

  // the famous words fill their big stones: as large as fits, with padding
  for (const block of blocks) {
    if (block.sentence && block.fame && (block.fame.crowned || block.fame.tall)) {
      block.fame = { ...block.fame, size: fitSize(block.sentence, block.text.width, block.text.height, scale, block.fame.size) };
    }
  }

  return { width: scale.width, height: round(totalHeight), blocks };
}
