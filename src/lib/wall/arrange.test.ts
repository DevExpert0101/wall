import { describe, expect, it } from "vitest";
import { centreOut, wallWidthFor } from "@/lib/wall/arrange";
import { EXPLORE_NARROW, EXPLORE_WIDE } from "@/lib/wall/engraved-layout";
import { centreOn, lerpView } from "@/lib/wall/viewport";

describe("the wall grows with its stones", () => {
  it("gets wider as more people write, within limits", () => {
    const few = wallWidthFor(10, EXPLORE_WIDE, false);
    const many = wallWidthFor(400, EXPLORE_WIDE, false);
    const huge = wallWidthFor(1_000_000, EXPLORE_WIDE, false);
    expect(few).toBe(1800);
    expect(many).toBeGreaterThan(few);
    expect(huge).toBe(12000);
    expect(wallWidthFor(400, EXPLORE_NARROW, true)).toBeLessThan(many);
  });
});

describe("most famous in the middle", () => {
  it("puts the first item in the central slot and the last ones at the edges", () => {
    const items = Array.from({ length: 25 }, (_, i) => i); // 0 = most important
    const placed = centreOut(items, 5);
    expect(placed).toHaveLength(25);
    expect(new Set(placed).size).toBe(25);
    expect(placed[12]).toBe(0); // the middle of a 5 x 5 wall
    expect([placed[0], placed[4], placed[20], placed[24]].every((v) => v! >= 20)).toBe(true);
  });

  it("leaves tiny walls alone", () => {
    expect(centreOut([1, 2], 3)).toEqual([1, 2]);
  });
});

describe("navigate", () => {
  it("centres a stone on the screen", () => {
    const v = centreOn({ x: 1000, y: 500, width: 200, height: 100 }, { width: 1000, height: 800 }, 1);
    expect(v.x + 1100 * v.k).toBeCloseTo(500);
    expect(v.y + 550 * v.k).toBeCloseTo(400);
  });

  it("glides from one view to another", () => {
    const a = { x: 0, y: 0, k: 1 };
    const b = { x: -400, y: -200, k: 1.5 };
    expect(lerpView(a, b, 0)).toEqual(a);
    expect(lerpView(a, b, 1)).toEqual(b);
    const mid = lerpView(a, b, 0.5);
    expect(mid.x).toBeLessThan(0);
    expect(mid.x).toBeGreaterThan(-400);
  });
});
