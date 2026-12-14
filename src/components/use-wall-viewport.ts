"use client";

import { useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";

export function useWallSize() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ width: 1, height: 1 });
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = viewport;
      if (!width || !height) return;
      setDims((previous) => previous.width === width && previous.height === height ? previous : { width, height });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);
  return { viewportRef, dims };
}

export function useWallGestures({ panBy, zoomAround, onStart, onEnd }: {
  panBy: (dx: number, dy: number) => void;
  zoomAround: (factor: number, x: number, y: number) => void;
  onStart?: () => void;
  onEnd?: () => void;
}) {
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragged = useRef(0);
  const pinch = useRef<number | null>(null);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    if (e.pointerType === "mouse") e.preventDefault();
    onStart?.();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) dragged.current = 0;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const previous = pointers.current.get(e.pointerId);
    if (!previous) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (distance > 0) {
        const rect = e.currentTarget.getBoundingClientRect();
        zoomAround(distance / pinch.current, (a!.x + b!.x) / 2 - rect.left, (a!.y + b!.y) / 2 - rect.top);
        pinch.current = distance;
      }
      dragged.current += 10;
      return;
    }
    const dx = e.clientX - previous.x;
    const dy = e.clientY - previous.y;
    dragged.current += Math.abs(dx) + Math.abs(dy);
    if (dragged.current > 4 && !e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.dataset.dragging = "true";
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    panBy(dx, dy);
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(e.pointerId)) return;
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) {
      delete e.currentTarget.dataset.dragging;
      onEnd?.();
    }
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
    onLostPointerCapture: onPointerUp,
    onPointerLeave(e: PointerEvent<HTMLDivElement>) {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) onPointerUp(e);
    },
    onClickCapture(e: MouseEvent<HTMLDivElement>) {
      if (e.detail > 0 && dragged.current > 6) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    onDragStart(e: MouseEvent<HTMLDivElement>) {
      e.preventDefault();
    },
  };
}
