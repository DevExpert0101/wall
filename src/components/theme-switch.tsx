"use client";

import { useEffect, useState } from "react";
import { applyTheme, parseTheme, resolveDocumentTheme } from "@/lib/design/theme";
import { DEFAULT_THEME, themes, type ThemeId } from "@/lib/design/tokens";

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="4.2" fill="currentColor" />
      <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <line key={deg} x1="12" y1="2.6" x2="12" y2="5" transform={`rotate(${deg} 12 12)`} />
        ))}
      </g>
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path d="M15.5 3.2a8.6 8.6 0 1 0 5.3 13.9A7.4 7.4 0 0 1 15.5 3.2z" fill="currentColor" />
    </svg>
  );
}

/**
 * One stone that flips the wall between the sun and the moon. Until a visitor
 * flips it, the wall follows the device; a flip is remembered in a cookie.
 */
export function ThemeSwitch() {
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME);

  useEffect(() => {
    // the boot script already applied the theme; follow it (and the device) after hydration
    const sync = () => setTheme(resolveDocumentTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  const next: ThemeId = theme === "moonlight" ? "daylight" : "moonlight";
  return (
    <div className="theme-switch">
      <button
        type="button"
        className="theme-switch-button"
        aria-label={`Switch to ${themes[next].label}`}
        title={`Switch to ${themes[next].label}`}
        onClick={() => {
          applyTheme(next);
          setTheme(next);
        }}
      >
        {theme === "moonlight" ? <MoonIcon /> : <SunIcon />}
      </button>
    </div>
  );
}

export function useThemeScheme() {
  const [scheme, setScheme] = useState<"dark" | "light">(themes[DEFAULT_THEME].scheme);

  useEffect(() => {
    const sync = () => {
      setScheme(themes[parseTheme(document.documentElement.getAttribute("data-theme"))].scheme);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  return scheme;
}
