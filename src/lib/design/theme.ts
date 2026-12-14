import { DEFAULT_THEME, THEME_IDS, type ThemeId, themes } from "@/lib/design/tokens";

/**
 * The theme follows the visitor's clock: Daylight from 06:00 to 18:00 local
 * time, Moonlight from 18:00 to 06:00. The theme stone switches it by hand;
 * that choice is kept in a cookie (so the server renders it straight away)
 * until the next sunrise or sunset, when the clock takes over again.
 */
export const THEME_COOKIE = "thewall-theme";

/** Local hours when the sun rises and sets on the wall. */
export const SUNRISE_HOUR = 6;
export const SUNSET_HOUR = 18;

/** The theme the clock asks for at this moment. */
export function themeForTime(at: Date = new Date()): ThemeId {
  const h = at.getHours();
  return h >= SUNRISE_HOUR && h < SUNSET_HOUR ? "daylight" : "moonlight";
}

/** The next 06:00 or 18:00 after `at`, local time. */
export function nextSwitch(at: Date = new Date()): Date {
  const next = new Date(at);
  next.setMinutes(0, 0, 0);
  const h = at.getHours();
  if (h < SUNRISE_HOUR) next.setHours(SUNRISE_HOUR);
  else if (h < SUNSET_HOUR) next.setHours(SUNSET_HOUR);
  else {
    next.setDate(next.getDate() + 1);
    next.setHours(SUNRISE_HOUR);
  }
  return next;
}

/**
 * Runs in <head> before first paint. A hand-picked theme (cookie) wins;
 * otherwise the clock decides, and the page switches itself at 06:00 and 18:00.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var a=${JSON.stringify(THEME_IDS)};var d=document.documentElement;var R=${SUNRISE_HOUR},S=${SUNSET_HOUR};function saved(){var c=document.cookie.match(/(?:^|; )${THEME_COOKIE}=([a-z]+)/);return c&&a.indexOf(c[1])!==-1?c[1]:null;}function byClock(){var h=new Date().getHours();return h>=R&&h<S?"daylight":"moonlight";}function set(){var t=saved();var pick=t||byClock();d.setAttribute("data-theme",pick);d.setAttribute("data-theme-pref",t?"chosen":"auto");d.style.colorScheme=pick==="moonlight"?"dark":"light";}function later(){var n=new Date(),h=n.getHours(),x=new Date(n);x.setMinutes(0,0,0);if(h<R)x.setHours(R);else if(h<S)x.setHours(S);else{x.setDate(x.getDate()+1);x.setHours(R);}setTimeout(function(){set();later();},Math.max(1000,x-n+500));}set();later();}catch(e){}})();`;

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return Boolean(value && (THEME_IDS as readonly string[]).includes(value));
}

export function parseTheme(value: string | null | undefined): ThemeId {
  return isThemeId(value) ? value : DEFAULT_THEME;
}

/** The automatic theme right now (by the visitor's clock). */
export function systemTheme(): ThemeId {
  return themeForTime(new Date());
}

/** A theme the visitor picked, from the cookie; null while it is automatic. */
export function readStoredTheme(): ThemeId | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=([a-z]+)`));
  return match && isThemeId(match[1]) ? match[1] : null;
}

/** Apply a hand-picked theme and keep it until the next sunrise or sunset. */
export function applyTheme(id: ThemeId, at: Date = new Date()) {
  const root = document.documentElement;
  root.setAttribute("data-theme", id);
  root.setAttribute("data-theme-pref", "chosen");
  root.style.colorScheme = themes[id].scheme;
  const seconds = Math.max(60, Math.round((nextSwitch(at).getTime() - at.getTime()) / 1000));
  document.cookie = `${THEME_COOKIE}=${id}; path=/; max-age=${seconds}; samesite=lax`;
}

export function resolveDocumentTheme(): ThemeId {
  if (typeof document === "undefined") return DEFAULT_THEME;
  return parseTheme(document.documentElement.getAttribute("data-theme"));
}
