"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { setWallMode, useWallMode, WALL_MODES } from "@/lib/wall/wall-mode";

/**
 * The wall's showing mode: one stone naming the current mode (Rising, Most 🔥,
 * ...). Pressing it opens a menu of all of them.
 */
export function NavModes() {
  const mode = useWallMode();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = WALL_MODES.find((m) => m.id === mode) ?? WALL_MODES[0]!;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="nav-modes" ref={root}>
      <button
        type="button"
        className="nav-mode-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Showing: ${current.label}. Change how the wall is shown`}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{current.label}</span>
        <span className="nav-mode-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open ? (
        <div className="nav-mode-menu" role="menu" aria-label="Show the wall by">
          {WALL_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="menuitemradio"
              aria-checked={mode === m.id}
              className="nav-mode-item"
              data-active={mode === m.id}
              onClick={() => {
                setWallMode(m.id);
                setOpen(false);
                if (pathname !== "/") router.push("/");
              }}
            >
              <strong>{m.label}</strong>
              <span>{m.hint}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Plain stones at the navbar's outer ends, so its content keeps its proportions on wide screens. */
export function NavSpacers({ side }: { side: "left" | "right" }) {
  return (
    <>
      {[1, 2].map((i) => (
        <span key={i} className={`nav-spacer is-${side} s-${i}`} aria-hidden="true" />
      ))}
    </>
  );
}
