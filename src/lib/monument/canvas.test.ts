import { describe, expect, it } from "vitest";
import {
  DEFAULT_CELL_HEIGHT,
  DEFAULT_CELL_WIDTH,
  monumentCanvasFrom,
  plotForPosition,
  screenForPosition,
  screensFor,
} from "@/lib/monument/canvas";

describe("Monument canvas geometry", () => {
  const canvas = monumentCanvasFrom();

  it("gives every sentence the same plot size", () => {
    const first = plotForPosition(1, canvas);
    const later = plotForPosition(8, canvas);
    expect(first.width).toBe(DEFAULT_CELL_WIDTH);
    expect(first.height).toBe(DEFAULT_CELL_HEIGHT);
    expect(later.width).toBe(first.width);
    expect(later.height).toBe(first.height);
  });

  it("places sentences at different on-canvas locations without moving earlier plots", () => {
    const one = plotForPosition(1, canvas);
    const two = plotForPosition(2, canvas);
    expect(one.x).toBeGreaterThanOrEqual(0);
    expect(one.y).toBeGreaterThanOrEqual(0);
    expect(one.x + one.width).toBeLessThanOrEqual(canvas.width);
    expect(one.y + one.height).toBeLessThanOrEqual(canvas.height);
    expect(two.x + two.width).toBeLessThanOrEqual(canvas.width);
    expect(two.y + two.height).toBeLessThanOrEqual(canvas.height);
    expect(one.x === two.x && one.y === two.y).toBe(false);
    expect(plotForPosition(1, canvas)).toEqual(one);
  });

  it("keeps one screen per band and does not invent a public product limit", () => {
    expect(canvas.width).toBeLessThanOrEqual(1920);
    expect(canvas.height).toBeLessThanOrEqual(1200);
    expect(monumentCanvasFrom({ capacity: null }).capacity).toBeNull();
    expect(monumentCanvasFrom({ width: 800, height: 400, cellWidth: 200, cellHeight: 100 }).perScreen).toBe(16);
    expect(monumentCanvasFrom({ capacity: 7 }).capacity).toBe(7);
  });
});

describe("Monument grows by screens (ISSUE-002)", () => {
  const canvas = monumentCanvasFrom();

  it("fits 25 per default screen and keeps the first screen's plots unchanged", () => {
    expect(canvas.perScreen).toBe(25);
    // Pinned values from the original one-screen formula: existing entries must not move.
    const spanX = canvas.width - canvas.cellWidth;
    const spanY = canvas.height - canvas.cellHeight;
    for (let position = 1; position <= 25; position += 1) {
      const mixed = (BigInt(position) * 747796405n + 17n) & 4294967295n;
      const mixedY = (BigInt(position) * 747796405n + 41n) & 4294967295n;
      expect(plotForPosition(position, canvas)).toMatchObject({
        x: Number(mixed % BigInt(spanX + 1)),
        y: Number(mixedY % BigInt(spanY + 1)),
      });
      expect(screenForPosition(position, canvas)).toBe(0);
    }
  });

  it("places Victor 26 and beyond on the next screens instead of refusing", () => {
    const twentySixth = plotForPosition(26, canvas);
    expect(screenForPosition(26, canvas)).toBe(1);
    expect(twentySixth.y).toBeGreaterThanOrEqual(canvas.height);
    expect(twentySixth.y + twentySixth.height).toBeLessThanOrEqual(canvas.height * 2);
    const hundredth = plotForPosition(100, canvas);
    expect(screenForPosition(100, canvas)).toBe(3);
    expect(hundredth.y).toBeGreaterThanOrEqual(canvas.height * 3);
    expect(screensFor([plotForPosition(1, canvas), twentySixth, hundredth], canvas)).toBe(4);
    expect(screensFor([], canvas)).toBe(1);
  });

  it("still honours an explicit operator cap", () => {
    const capped = monumentCanvasFrom({ capacity: 30 });
    expect(plotForPosition(30, capped).position).toBe(30);
    expect(() => plotForPosition(31, capped)).toThrow(/full/i);
  });
});
