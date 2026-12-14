import type { WallBlock } from "@/lib/wall/engraved-layout";

/**
 * Pan and zoom for the home wall, as pure functions so they can be tested.
 * A view is a translation (x, y in screen pixels) and a zoom k: a wall point
 * (u, v) lands on screen at (x + u * k, y + v * k).
 */

export type View = { x: number; y: number; k: number };

/** How far a visitor may zoom out and in. */
export const ZOOM_MIN = 0.3;
export const ZOOM_MAX = 2;

export function clampZoom(k: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k));
}

/** Zoom by `factor`, keeping the wall point under (px, py) where it is. */
export function zoomAt(view: View, factor: number, px: number, py: number): View {
  const k = clampZoom(view.k * factor);
  const ratio = k / view.k;
  return { k, x: px - (px - view.x) * ratio, y: py - (py - view.y) * ratio };
}

/** Wheel delta to zoom factor: a notch of a mouse wheel is about 10%. */
export function wheelFactor(deltaY: number, deltaMode = 0): number {
  const pixels = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.exp(-pixels * 0.0012);
}

/**
 * Keep the wall on screen: it may not be dragged away beyond a small margin.
 * When the wall is narrower (or shorter) than the screen, it is centred.
 */
export function clampPan(
  view: View,
  wall: { width: number; height: number },
  screen: { width: number; height: number },
  margin = 96,
): View {
  const w = wall.width * view.k;
  const h = wall.height * view.k;
  const x = w <= screen.width ? (screen.width - w) / 2 : Math.min(margin, Math.max(screen.width - w - margin, view.x));
  const y = h <= screen.height ? Math.min(margin, Math.max(0, view.y)) : Math.min(margin, Math.max(screen.height - h - margin, view.y));
  return { k: view.k, x, y };
}

/** The smallest zoom at which the wall still covers the whole screen (no empty edges). */
export function coverZoom(wall: { width: number; height: number }, screen: { width: number; height: number }): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, screen.width / wall.width, screen.height / wall.height));
}

/** Is the bottom of what is loaded close to coming into view? Then load more. */
export function needsMore(view: View, wallHeight: number, screenHeight: number, ahead = 700): boolean {
  const visibleBottom = (screenHeight - view.y) / view.k;
  return visibleBottom + ahead >= wallHeight;
}

/** The view that puts a wall rectangle at the centre of the screen, at zoom k. */
export function centreOn(
  rect: { x: number; y: number; width: number; height: number },
  screen: { width: number; height: number },
  k: number,
): View {
  const kk = clampZoom(k);
  return {
    k: kk,
    x: screen.width / 2 - (rect.x + rect.width / 2) * kk,
    y: screen.height / 2 - (rect.y + rect.height / 2) * kk,
  };
}

type ViewportSize = { width: number; height: number };
type AnchorBlock = Pick<WallBlock, "key" | "x" | "y" | "width" | "height" | "sentence">;

/** Keep the same point on the nearest surviving sentence when the courses are rebuilt. */
export function preserveWallPosition(
  view: View,
  previous: readonly AnchorBlock[],
  next: ReadonlyMap<string, AnchorBlock>,
  oldScreen: ViewportSize,
  newScreen: ViewportSize,
): View {
  const centreX = (oldScreen.width / 2 - view.x) / view.k;
  const centreY = (oldScreen.height / 2 - view.y) / view.k;
  const offsetX = (newScreen.width - oldScreen.width) / 2;
  const offsetY = (newScreen.height - oldScreen.height) / 2;
  let anchor: { dx: number; dy: number; distance: number } | undefined;

  for (const old of previous) {
    if (!old.sentence || old.width <= 0 || old.height <= 0) continue;
    const updated = next.get(old.key);
    if (!updated?.sentence) continue;
    const u = Math.max(0, Math.min(1, (centreX - old.x) / old.width));
    const v = Math.max(0, Math.min(1, (centreY - old.y) / old.height));
    const x = old.x + u * old.width;
    const y = old.y + v * old.height;
    const distance = (x - centreX) ** 2 + (y - centreY) ** 2;
    if (anchor && distance >= anchor.distance) continue;
    anchor = { dx: x - (updated.x + u * updated.width), dy: y - (updated.y + v * updated.height), distance };
    if (distance === 0) break;
  }

  return {
    k: view.k,
    x: view.x + offsetX + (anchor?.dx ?? 0) * view.k,
    y: view.y + offsetY + (anchor?.dy ?? 0) * view.k,
  };
}

/** Ease between two views (t in 0..1), for "Navigate". */
export function lerpView(a: View, b: View, t: number): View {
  const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, k: a.k + (b.k - a.k) * e };
}

/** Is any edge of the loaded wall close to coming into view? The wall grows outwards, so look all round. */
export function nearEdge(
  view: View,
  wall: { width: number; height: number },
  screen: { width: number; height: number },
  ahead = 500,
): boolean {
  const left = -view.x / view.k;
  const top = -view.y / view.k;
  const right = (screen.width - view.x) / view.k;
  const bottom = (screen.height - view.y) / view.k;
  return left < ahead || top < ahead || right > wall.width - ahead || bottom > wall.height - ahead;
}
