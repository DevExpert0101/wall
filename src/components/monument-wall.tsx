"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { WallSvg } from "@/components/engraved-wall";
import { HomeWallLight } from "@/components/home-wall-light";
import { StoneModal } from "@/components/stone-modal";
import { useWallGestures, useWallSize } from "@/components/use-wall-viewport";
import { BRAND } from "@/lib/brand";
import { EXPLORE_NARROW, EXPLORE_WIDE, layoutCentredWall, type WallBlock, type WallSentence } from "@/lib/wall/engraved-layout";
import { centreOn, clampPan, coverZoom, preserveWallPosition, wheelFactor, zoomAt, ZOOM_MAX, type View } from "@/lib/wall/viewport";

export function MonumentWall({ sentences, featuredId }: { sentences: WallSentence[]; featuredId?: string }) {
  const { viewportRef, dims } = useWallSize();
  const narrow = dims.width > 1 && dims.width < 640;
  const startZoom = narrow ? 0.68 : 0.9;
  const scale = useMemo(() => {
    const base = narrow ? EXPLORE_NARROW : EXPLORE_WIDE;
    return { ...base, width: Math.max(base.width, Math.ceil(dims.width * 1.65 / startZoom)), metaHeight: 72 };
  }, [dims.width, narrow, startZoom]);
  const layout = useMemo(() => layoutCentredWall(sentences, scale, {
    seed: "monument",
    featureId: featuredId,
    rankBy: featuredId ? "order" : "random",
    span: narrow ? 2 : 3,
    featureMax: narrow ? Math.min(430, (dims.width - 32) / startZoom) : undefined,
    minCourses: Math.max(5, Math.ceil(dims.height * 1.4 / (startZoom * (scale.lineHeight * 2 + scale.padY * 2)))),
    tallMax: 0,
  }), [dims, featuredId, narrow, scale, sentences, startZoom]);
  const byKey = useMemo(() => new Map(layout.blocks.map((block) => [block.key, block])), [layout]);

  const midpoint = byKey.get(featuredId ?? "") ?? { ...layout, x: 0, y: 0 };
  const initialView = centreOn(midpoint, dims, startZoom);
  const viewRef = useRef<View>(initialView);
  const [view, setView] = useState(initialView);
  const [opened, setOpened] = useState<{ block: WallBlock; from: DOMRect } | null>(null);
  const floor = coverZoom(layout, dims);
  const previous = useRef<{ layout: typeof layout; dims: typeof dims } | null>(null);

  const apply = useCallback((wanted: View) => {
    const clamped = clampPan(wanted, layout, dims, 0);
    viewRef.current = clamped;
    setView(clamped);
  }, [dims, layout]);

  useLayoutEffect(() => {
    if (dims.width <= 1 || dims.height <= 1) return;
    const last = previous.current;
    const centre = byKey.get(featuredId ?? "") ?? { ...layout, x: 0, y: 0 };
    const next = last
      ? preserveWallPosition(viewRef.current, last.layout.blocks, byKey, last.dims, dims)
      : centreOn(centre, dims, startZoom);
    previous.current = { layout, dims };
    apply(next.k < floor ? zoomAt(next, floor / next.k, dims.width / 2, dims.height / 2) : next);
  }, [apply, byKey, dims, featuredId, floor, layout, startZoom]);

  const zoomAround = useCallback((factor: number, x: number, y: number) => {
    const current = viewRef.current;
    const zoom = Math.min(ZOOM_MAX, Math.max(floor, current.k * factor));
    if (Math.abs(zoom - current.k) > 0.0001) apply(zoomAt(current, zoom / current.k, x, y));
  }, [apply, floor]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const rect = viewport!.getBoundingClientRect();
      zoomAround(wheelFactor(e.deltaY, e.deltaMode), e.clientX - rect.left, e.clientY - rect.top);
    }
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, [viewportRef, zoomAround]);

  function panBy(dx: number, dy: number) {
    const current = viewRef.current;
    apply({ ...current, x: current.x + dx, y: current.y + dy });
  }

  const gestures = useWallGestures({ panBy, zoomAround });
  const zoomBy = (factor: number) => zoomAround(factor, dims.width / 2, dims.height / 2);
  const reset = () => apply(centreOn(midpoint, dims, Math.max(floor, startZoom)));
  const openStone = useCallback((block: WallBlock, from: DOMRect) => setOpened({ block, from }), []);
  const closeStone = useCallback(() => setOpened(null), []);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowLeft") panBy(90, 0);
    else if (e.key === "ArrowRight") panBy(-90, 0);
    else if (e.key === "ArrowUp") panBy(0, 90);
    else if (e.key === "ArrowDown") panBy(0, -90);
    else if (e.key === "+" || e.key === "=") zoomBy(1.25);
    else if (e.key === "-") zoomBy(0.8);
    else if (e.key === "0") reset();
    else return;
    e.preventDefault();
  }

  return (
    <main className="monument-wall home-wall" aria-labelledby="monument-title">
      <h1 id="monument-title" className="sr-only">{BRAND.monument}</h1>
      <div
        ref={viewportRef}
        className="home-wall-viewport"
        tabIndex={0}
        aria-label="Drag to explore the Monument. Scroll or pinch to zoom. Arrow keys move, plus and minus zoom, 0 goes back to the middle."
        {...gestures}
        onKeyDown={onKeyDown}
        onFocusCapture={(e) => {
          const stone = (e.target as Element).closest<SVGElement>(".engraved-block[data-key]");
          const block = byKey.get(stone?.dataset.key ?? "");
          if (!stone || !block) return;
          const rect = stone.getBoundingClientRect();
          const viewport = e.currentTarget.getBoundingClientRect();
          if (rect.left < viewport.left || rect.top < viewport.top || rect.right > viewport.right || rect.bottom > viewport.bottom) {
            apply(centreOn(block, dims, viewRef.current.k));
          }
        }}
      >
        <div className="home-wall-plane" data-unmeasured={dims.width <= 1 || undefined} style={{
          width: layout.width,
          height: layout.height,
          transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.k})`,
        }}>
          <WallSvg layout={layout} scale={scale} id="monument" variant="wide" onOpen={openStone} />
        </div>
        <HomeWallLight />
      </div>
      {sentences.length === 0 ? (
        <p className="home-wall-notice" role="status">
          The first stone is waiting for a Wall to seal. <Link href="/" className="underline">Read the current Wall</Link>
        </p>
      ) : null}
      <div className="home-wall-zoom" role="group" aria-label="Zoom">
        <button type="button" onClick={() => zoomBy(1.25)} disabled={view.k >= ZOOM_MAX} aria-label="Zoom in">+</button>
        <button type="button" onClick={reset} aria-label="Back to the middle">⌂</button>
        <button type="button" onClick={() => zoomBy(0.8)} disabled={view.k <= floor + 0.001} aria-label="Zoom out">−</button>
      </div>
      {opened ? (
        <StoneModal key={opened.block.key} block={opened.block} from={opened.from} onClose={closeStone} linkLabel="View sealed record" />
      ) : null}
    </main>
  );
}
