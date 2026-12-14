"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** Fixed courses follow the reading surface as it grows. */
export function StoneMarginGrid({ children }: { children: React.ReactNode }) {
  const marginRef = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(8);

  useLayoutEffect(() => {
    const margin = marginRef.current;
    const stone = margin?.firstElementChild;
    if (!margin || !stone) return;

    const measure = () => {
      const height = stone.getBoundingClientRect().height;
      if (height === 0) {
        setCount(1);
        return;
      }
      const style = getComputedStyle(margin);
      const gap = Number.parseFloat(style.rowGap) || 0;
      setCount(Math.max(1, Math.ceil((margin.clientHeight + gap) / (height + gap))));
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(margin);
    observer.observe(stone);
    return () => observer.disconnect();
  }, []);

  const courses = Array.from({ length: count }, (_, i) => <div key={i} className="stone-margin-block" />);

  return (
    <div className="stone-page-grid">
      <div ref={marginRef} className="stone-margin is-left" aria-hidden="true">{courses}</div>
      <div className="stone-page-content">{children}</div>
      <div className="stone-margin is-right" aria-hidden="true">{courses}</div>
    </div>
  );
}

/** A stone page: its content course between two margin columns of plain stone. */
export function StonePage({ children, after }: { children: React.ReactNode; after?: React.ReactNode }) {
  return (
    <main className="stone-page">
      <StoneMarginGrid>{children}</StoneMarginGrid>
      {after}
    </main>
  );
}
