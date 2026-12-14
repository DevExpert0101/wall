"use client";

import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

export type StoneMenuAction = "open" | "center" | "copy";

export function StoneContextMenu({ x, y, invitation, onAction, onDismiss }: {
  x: number;
  y: number;
  invitation: boolean;
  onAction: (action: StoneMenuAction) => void;
  onDismiss: (restoreFocus: boolean) => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const margin = 8;
    menu.style.left = `${Math.max(margin, Math.min(x, window.innerWidth - menu.offsetWidth - margin))}px`;
    menu.style.top = `${Math.max(margin, Math.min(y, window.innerHeight - menu.offsetHeight - margin))}px`;
    menu.querySelector("button")?.focus({ preventScroll: true });
  }, [x, y]);

  useLayoutEffect(() => {
    function dismissOutside(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) onDismiss(false);
    }
    function dismissOnResize() { onDismiss(false); }
    document.addEventListener("pointerdown", dismissOutside, true);
    window.addEventListener("resize", dismissOnResize);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      window.removeEventListener("resize", dismissOnResize);
    };
  }, [onDismiss]);

  return createPortal(
    <div
      ref={menuRef}
      className="stone-context-menu"
      role="menu"
      aria-label="Stone actions"
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === "Escape" || event.key === "Tab") {
          if (event.key === "Escape") event.preventDefault();
          onDismiss(true);
          return;
        }
        const items = Array.from(event.currentTarget.querySelectorAll("button"));
        const index = items.findIndex((item) => item === document.activeElement);
        let next: number;
        switch (event.key) {
          case "ArrowUp": next = (index - 1 + items.length) % items.length; break;
          case "ArrowDown": next = (index + 1) % items.length; break;
          case "Home": next = 0; break;
          case "End": next = items.length - 1; break;
          default: return;
        }
        event.preventDefault();
        items[next]?.focus();
      }}
    >
      <button type="button" role="menuitem" tabIndex={-1} onClick={() => onAction("open")}>
        {invitation ? "Engrave here" : "Open stone"}
      </button>
      <button type="button" role="menuitem" tabIndex={-1} onClick={() => onAction("center")}>Center on stone</button>
      {invitation ? null : (
        <button type="button" role="menuitem" tabIndex={-1} onClick={() => onAction("copy")}>Copy inscription</button>
      )}
    </div>,
    document.body,
  );
}
