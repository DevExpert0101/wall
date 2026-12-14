import type { WallScale } from "@/lib/wall/engraved-layout";

/**
 * How wide the home wall should be for n stones, so it grows in both
 * directions as people write: about 1.6 times as wide as it is tall.
 */
export function wallWidthFor(n: number, scale: WallScale, narrow: boolean, minWidth = 0): number {
  const stoneArea = narrow ? 36_000 : 62_000;
  const aspect = narrow ? 1.25 : 1.6;
  const raw = Math.sqrt(Math.max(1, n) * stoneArea * aspect);
  const min = narrow ? 900 : 1800;
  const max = narrow ? 6000 : 12000;
  return Math.round(Math.min(max, Math.max(min, minWidth, raw, scale.maxBlock * 2)) / 100) * 100;
}

/**
 * Order items so the first (most important) end up in the middle of the wall
 * and the rest ring outwards. Courses are filled left to right, top to
 * bottom, so we estimate each slot's distance from the centre and hand the
 * nearest slots to the most important items.
 */
export function centreOut<T>(items: T[], perCourse: number): T[] {
  const n = items.length;
  if (n <= 2) return items;
  const per = Math.max(1, Math.round(perCourse));
  const rows = Math.ceil(n / per);
  const slots = Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / per);
    const c = i % per;
    const dy = (r - (rows - 1) / 2) * 1.6; // courses are shorter than stones are wide
    const dx = c - (per - 1) / 2;
    return { i, d: Math.hypot(dx, dy) };
  });
  const nearest = [...slots].sort((a, b) => a.d - b.d || a.i - b.i);
  const placed: T[] = new Array(n);
  nearest.forEach((slot, rank) => {
    placed[slot.i] = items[rank]!;
  });
  return placed;
}
