import { describe, expect, it } from "vitest";
import { clampPan, clampZoom, needsMore, preserveWallPosition, wheelFactor, ZOOM_MAX, ZOOM_MIN, zoomAt } from "@/lib/wall/viewport";

describe("zoom", () => {
  it("stops at the limits", () => {
    expect(clampZoom(10)).toBe(ZOOM_MAX);
    expect(clampZoom(0.01)).toBe(ZOOM_MIN);
    expect(clampZoom(1.3)).toBe(1.3);
  });

  it("keeps the point under the cursor fixed while zooming", () => {
    const before = { x: -200, y: -100, k: 1 };
    const after = zoomAt(before, 1.5, 400, 300);
    const wallPoint = { u: (400 - before.x) / before.k, v: (300 - before.y) / before.k };
    expect(after.x + wallPoint.u * after.k).toBeCloseTo(400);
    expect(after.y + wallPoint.v * after.k).toBeCloseTo(300);
  });

  it("does not move the wall once a limit is reached", () => {
    const atMax = { x: 10, y: 20, k: ZOOM_MAX };
    expect(zoomAt(atMax, 1.5, 300, 300)).toEqual(atMax);
  });

  it("zooms in on scroll up and out on scroll down", () => {
    expect(wheelFactor(-100)).toBeGreaterThan(1);
    expect(wheelFactor(100)).toBeLessThan(1);
    expect(wheelFactor(3, 1)).toBeCloseTo(wheelFactor(48, 0));
  });
});

describe("pan", () => {
  const wall = { width: 2600, height: 3000 };
  const screen = { width: 1440, height: 800 };

  it("cannot drag the wall away past a small margin", () => {
    expect(clampPan({ x: 900, y: 900, k: 1 }, wall, screen).x).toBe(96);
    expect(clampPan({ x: 900, y: 900, k: 1 }, wall, screen).y).toBe(96);
    const far = clampPan({ x: -99999, y: -99999, k: 1 }, wall, screen);
    expect(far.x).toBe(screen.width - wall.width - 96);
    expect(far.y).toBe(screen.height - wall.height - 96);
  });

  it("centres a wall narrower than the screen", () => {
    expect(clampPan({ x: -500, y: 0, k: 0.5 }, wall, screen).x).toBe((1440 - 1300) / 2);
    expect(ZOOM_MIN).toBe(0.3);
  });
});

describe("loading more", () => {
  const sentence = { id: "sentence", text: "The view stays here.", publicNumber: 1, reactionCount: 0 };
  const stone = { key: "sentence", x: 400, y: 200, width: 250, height: 150, sentence };
  const screen = { width: 500, height: 300 };

  it("preserves the zoom and the exact point beneath the visitor after a stone moves and grows", () => {
    const view = { x: -750, y: -350, k: 2 };
    const moved = { ...stone, x: 650, y: 400, width: 400, height: 300 };
    const after = preserveWallPosition(view, [stone], new Map([[moved.key, moved]]), screen, screen);

    expect(after.k).toBe(view.k);
    expect(after.x + (moved.x + moved.width * 0.4) * after.k).toBe(screen.width / 2);
    expect(after.y + (moved.y + moved.height / 3) * after.k).toBe(screen.height / 2);
  });

  it("ignores recycled blank stones and preserves the camera when nothing survives", () => {
    const view = { x: -200, y: -100, k: 1.6 };
    const blank = { ...stone, key: "blank", sentence: null };
    const after = preserveWallPosition(
      view, [blank, stone], new Map([[blank.key, { ...blank, x: 900 }]]), screen, screen,
    );
    expect(after).toEqual(view);
  });

  it("keeps its point at the new centre after a viewport resize", () => {
    const view = { x: -750, y: -350, k: 2 };
    const larger = { width: 800, height: 400 };
    expect(preserveWallPosition(view, [stone], new Map([[stone.key, stone]]), screen, larger))
      .toEqual({ x: -600, y: -300, k: 2 });
  });

  it("asks for more when the loaded wall's bottom is near the screen", () => {
    expect(needsMore({ x: 0, y: 0, k: 1 }, 3000, 800)).toBe(false);
    expect(needsMore({ x: 0, y: -1800, k: 1 }, 3000, 800)).toBe(true);
    // zoomed out, more of the wall is on screen, so a shorter wall needs more sooner
    expect(needsMore({ x: 0, y: 0, k: 1 }, 2000, 800)).toBe(false);
    expect(needsMore({ x: 0, y: 0, k: 0.5 }, 2000, 800)).toBe(true);
  });
});

describe("no empty edges", () => {
  it("never zooms out past covering the screen", async () => {
    const { coverZoom } = await import("@/lib/wall/viewport");
    expect(coverZoom({ width: 2600, height: 3000 }, { width: 1440, height: 800 })).toBe(0.5538461538461539);
    expect(coverZoom({ width: 6000, height: 6000 }, { width: 1440, height: 800 })).toBe(0.3);
  });

  it("with no margin, the wall's edge stops exactly at the screen's edge", () => {
    const far = clampPan({ x: 500, y: -99999, k: 1 }, { width: 2600, height: 3000 }, { width: 1440, height: 800 }, 0);
    expect(far.x).toBe(0);
    expect(far.y).toBe(800 - 3000);
  });
});
