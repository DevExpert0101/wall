import { describe, expect, it } from "vitest";
import { FAMOUS_SENTENCES, famousForDay } from "@/lib/content/famous-sentences";
import { MESSAGE_MAX_GRAPHEMES } from "@/lib/constants";

describe("famous sentences", () => {
  it("ships at least 50, each with its author, unique, and within the Wall's limit", () => {
    expect(FAMOUS_SENTENCES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(FAMOUS_SENTENCES.map((s) => s.id)).size).toBe(FAMOUS_SENTENCES.length);
    expect(new Set(FAMOUS_SENTENCES.map((s) => s.text)).size).toBe(FAMOUS_SENTENCES.length);
    for (const s of FAMOUS_SENTENCES) {
      expect(s.author.trim().length).toBeGreaterThan(1);
      expect(Array.from(s.text).length).toBeLessThanOrEqual(MESSAGE_MAX_GRAPHEMES);
    }
  });

  it("picks the same day's selection for everyone, without repeats, and a different one tomorrow", () => {
    const day = new Date("2026-12-03T10:00:00Z");
    const a = famousForDay(18, day);
    expect(a).toEqual(famousForDay(18, new Date("2026-12-03T23:00:00Z")));
    expect(new Set(a.map((s) => s.id)).size).toBe(18);
    expect(famousForDay(18, new Date("2026-12-04T10:00:00Z")).map((s) => s.id)).not.toEqual(a.map((s) => s.id));
  });
});
