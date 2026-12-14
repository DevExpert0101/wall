import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyTheme,
  isThemeId,
  nextSwitch,
  parseTheme,
  readStoredTheme,
  THEME_BOOT_SCRIPT,
  THEME_COOKIE,
  themeForTime,
} from "@/lib/design/theme";
import { DEFAULT_THEME, THEME_IDS, themes } from "@/lib/design/tokens";

function at(hour: number, minute = 0) {
  return new Date(2026, 11, 3, hour, minute, 0);
}

afterEach(() => {
  document.cookie = `${THEME_COOKIE}=; path=/; max-age=0`;
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-theme-pref");
  vi.useRealTimers();
});

describe("themes", () => {
  it("ships the wall by day and by night", () => {
    expect(THEME_IDS).toEqual(["daylight", "moonlight"]);
    expect(DEFAULT_THEME).toBe("daylight");
    expect(themes.daylight.scheme).toBe("light");
    expect(themes.moonlight.scheme).toBe("dark");
  });

  it("rejects unknown and retired theme ids", () => {
    expect(isThemeId("daylight")).toBe(true);
    expect(isThemeId("system")).toBe(false);
    expect(parseTheme("obsidian")).toBe(DEFAULT_THEME);
  });
});

describe("the theme follows the clock", () => {
  it("is Daylight from 06:00 to 18:00 and Moonlight otherwise", () => {
    expect(themeForTime(at(5, 59))).toBe("moonlight");
    expect(themeForTime(at(6, 0))).toBe("daylight");
    expect(themeForTime(at(12, 30))).toBe("daylight");
    expect(themeForTime(at(17, 59))).toBe("daylight");
    expect(themeForTime(at(18, 0))).toBe("moonlight");
    expect(themeForTime(at(23, 30))).toBe("moonlight");
  });

  it("knows the next sunrise or sunset", () => {
    expect(nextSwitch(at(3)).getHours()).toBe(6);
    expect(nextSwitch(at(9)).getHours()).toBe(18);
    const late = nextSwitch(at(21));
    expect(late.getHours()).toBe(6);
    expect(late.getDate()).toBe(4);
  });

  it("boot script picks by the clock before paint, unless a theme was picked by hand", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(20));
    new Function(THEME_BOOT_SCRIPT)();
    expect(document.documentElement.getAttribute("data-theme")).toBe("moonlight");
    expect(document.documentElement.getAttribute("data-theme-pref")).toBe("auto");
    document.cookie = `${THEME_COOKIE}=daylight; path=/`;
    new Function(THEME_BOOT_SCRIPT)();
    expect(document.documentElement.getAttribute("data-theme")).toBe("daylight");
    expect(document.documentElement.getAttribute("data-theme-pref")).toBe("chosen");
  });

  it("switches itself at sunset while the page is open", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(17, 59));
    new Function(THEME_BOOT_SCRIPT)();
    expect(document.documentElement.getAttribute("data-theme")).toBe("daylight");
    vi.advanceTimersByTime(2 * 60 * 1000);
    expect(document.documentElement.getAttribute("data-theme")).toBe("moonlight");
  });
});

describe("switching by hand", () => {
  it("keeps the pick in a cookie only until the next sunrise or sunset", () => {
    applyTheme("moonlight", at(10));
    expect(document.documentElement.getAttribute("data-theme")).toBe("moonlight");
    expect(readStoredTheme()).toBe("moonlight");
    // the cookie lasts the 8 hours until 18:00 (jsdom does not expose max-age, so check the writer)
    const set = vi.spyOn(document, "cookie", "set");
    applyTheme("daylight", at(10));
    expect(set.mock.calls[0]![0]).toContain(`max-age=${8 * 3600}`);
    set.mockRestore();
  });
});
