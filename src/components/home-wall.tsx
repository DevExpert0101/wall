"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { WallSvg } from "@/components/engraved-wall";
import { HomeWallLight } from "@/components/home-wall-light";
import { updateWallPulse, useWallPulse } from "@/components/nav-clock";
import { PublishDialog } from "@/components/publish-dialog";
import { StoneContextMenu, type StoneMenuAction } from "@/components/stone-context-menu";
import { StoneModal } from "@/components/stone-modal";
import { useWallGestures, useWallSize } from "@/components/use-wall-viewport";
import { famousStone, type FamousSentence } from "@/lib/content/famous-sentences";
import { useSyncedNow } from "@/lib/event/clock";
import { phaseAfterClock } from "@/lib/event/remaining";
import type { EventSnapshot, PublicMessage } from "@/lib/types";
import { editionNumberOf, formatWallEdition, wallTitle } from "@/lib/utils";
import { wallWidthFor } from "@/lib/wall/arrange";
import {
  EXPLORE_NARROW,
  EXPLORE_WIDE,
  crownedOf,
  layoutCentredWall,
  type WallBlock,
  type WallLayout,
  type WallSentence,
} from "@/lib/wall/engraved-layout";
import {
  centreOn,
  clampPan,
  coverZoom,
  lerpView,
  nearEdge,
  preserveWallPosition,
  wheelFactor,
  zoomAt,
  ZOOM_MAX,
  ZOOM_MIN,
  type View,
} from "@/lib/wall/viewport";

const PAGE = 50;

import { useWallMode, type WallSort } from "@/lib/wall/wall-mode";
export type { WallSort };

/** A shuffle seed for this visit, so Random pages stay consistent while you wander. */
function visitSalt(): string {
  try {
    const key = "thewall:salt";
    const found = sessionStorage.getItem(key);
    if (found) return found;
    const made = Math.random().toString(36).slice(2, 12);
    sessionStorage.setItem(key, made);
    return made;
  } catch {
    return "visit";
  }
}

const SEEN_KEY = "thewall:seen";
function seenNumbers(): number[] {
  try {
    return JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? "[]") as number[];
  } catch {
    return [];
  }
}
function rememberSeen(n: number) {
  try {
    const list = [...new Set([...seenNumbers(), n])].slice(-200);
    sessionStorage.setItem(SEEN_KEY, JSON.stringify(list));
  } catch {
    // private browsing
  }
}
/** Below this many sentences today, famous words top the wall up so the first view is full. */
const QUIET_DAY = 160;
/** Rough wall area one stone takes, used to size the first view. */
const STONE_AREA = { wide: 62_000, narrow: 36_000 };
/** The first view follows the page width: phones a little closer, wide screens further out. */
function startZoomFor(width: number): number {
  if (width <= 1) return 0.5;
  if (width < 640) return 0.5;
  if (width < 1024) return 0.54;
  return Math.min(0.62, Math.max(0.45, width / 3200));
}
/** The wall reaches past the first view in every direction, by this much. */
const WALL_REACH = 1.7;
/** The wall has no size limit: every sentence of the day can join it (only the
 * stones near the view are drawn, so a huge wall stays light). */
const MAX_LOADED = Number.POSITIVE_INFINITY;
/** Loading more waits at least this long after the last load (server load, rate limits). */
const LOAD_GAP_MS = 900;
/** Orders that list only some sentences (Rising: 🔥 in the last hour; Gems; Final hour)
 * continue on the wall with the rest of the day's sentences in this order. */
const TAIL_SORT: Partial<Record<WallSort, WallSort>> = { rising: "hot", gems: "hot", final: "new" };

const NARROW_QUERY = "(max-width: 639px)";
const MAP_WIDTH = 200;

function subscribeNarrow(onChange: () => void) {
  const query = window.matchMedia(NARROW_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useNarrow(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false,
  );
}

/** Time left on the Wall, abbreviated to fit the invitation stone. */
export function formatLeft(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

/** Case- and accent-insensitive match on a sentence and its author. */
export function matchesQuery(sentence: WallSentence, query: string): boolean {
  const fold = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = fold(query.trim());
  if (!q) return false;
  // "#4291" or "4291": find a sentence by its public number
  const number = q.match(/^#?0*(\d{1,7})$/);
  if (number) return sentence.publicNumber > 0 && sentence.publicNumber === Number(number[1]);
  return fold(sentence.text).includes(q) || fold(sentence.author ?? "").includes(q);
}

/**
 * Explore the current event's inscriptions, with historical quotations
 * filling quiet courses.
 */
export function HomeWall({
  event,
  initialMessages,
  initialCursor,
  famous,
}: {
  event: EventSnapshot;
  initialMessages: PublicMessage[];
  initialCursor: string | null;
  famous: readonly FamousSentence[];
}) {
  const narrow = useNarrow();
  const router = useRouter();
  const baseScale = narrow ? EXPLORE_NARROW : EXPLORE_WIDE;

  const pulse = useWallPulse();
  const wallNumber = editionNumberOf(event);
  const view = pulse?.id === event.id && editionNumberOf(pulse) === wallNumber ? pulse : event;
  const { serverNow } = view;
  const now = useSyncedNow(serverNow);
  const clock = phaseAfterClock(view.phase, view.startsAt, view.endsAt, now);
  const writable = clock.phase === "live" && clock.remaining > 0;
  const [publishing, setPublishing] = useState(false);
  const nextRefreshAt = useRef(0);
  const refreshForNewWall = useCallback((id: unknown, edition: unknown) => {
    const changed = (typeof id === "string" && id !== event.id) ||
      (typeof edition === "number" && edition !== wallNumber);
    if (!changed) return false;
    if (performance.now() >= nextRefreshAt.current) {
      nextRefreshAt.current = performance.now() + 3000;
      router.refresh();
    }
    return true;
  }, [event.id, wallNumber, router]);

  useEffect(() => {
    updateWallPulse(event);
  }, [event]);

  useEffect(() => {
    if (pulse && pulse.serverNow >= event.serverNow) refreshForNewWall(pulse.id, pulse.editionNumber);
  }, [event.serverNow, pulse, refreshForNewWall]);

  // ——— the screen, measured before the first layout so the wall can fill it ———
  const { viewportRef, dims } = useWallSize();
  const startZoom = startZoomFor(dims.width);

  // ——— what is on the wall ———
  // the order of the wall: Rising (the README's score, the default), Most 🔥, New, ...
  // the showing mode is chosen in the navbar (Rising by default)
  const sort = useWallMode();
  const [notice, setNotice] = useState<string | null>(null);
  const [messages, setMessages] = useState(initialMessages);
  const [cursor, setCursor] = useState(initialCursor);
  const [famousShown, setFamousShown] = useState(initialCursor === null);
  const loading = useRef(false);

  // While the visitor holds or moves the wall (drag, pinch, map drag, glide,
  // wheel), newly loaded sentences wait here and join only when they let go,
  // so the wall never re-lays itself under their hand.
  const holding = useRef(false);
  const busyUntil = useRef(0);
  const waiting = useRef<PublicMessage[]>([]);
  const isBusy = () => holding.current || performance.now() < busyUntil.current;
  const markBusy = (ms: number) => {
    busyUntil.current = Math.max(busyUntil.current, performance.now() + ms);
  };
  const mergeMessages = useCallback((incoming: PublicMessage[]) => {
    setMessages((current) => {
      const seen = new Set(current.map((m) => m.id));
      const fresh = incoming.filter((m) => {
        if (seen.has(m.id)) return false;
        seen.add(m.id); // a sentence can arrive in two pages (Rising, then Most 🔥)
        return true;
      });
      return fresh.length ? [...current, ...fresh] : current;
    });
  }, []);
  const addMessages = useCallback(
    (incoming: PublicMessage[]) => {
      if (isBusy()) waiting.current.push(...incoming);
      else mergeMessages(incoming);
    },
    [mergeMessages],
  );
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (waiting.current.length > 0 && !isBusy()) {
        const batch = waiting.current;
        waiting.current = [];
        mergeMessages(batch);
      }
    }, 300);
    return () => window.clearInterval(timer);
  }, [mergeMessages]);

  const lastLoad = useRef(0);
  // after a short order runs out, the wall continues with the rest of the day
  const [tail, setTail] = useState(false);
  const loadMore = useCallback(async () => {
    if (loading.current) return;
    if (messages.length >= MAX_LOADED) {
      setFamousShown(true);
      return;
    }
    if (cursor === null) {
      if (!tail && TAIL_SORT[sort]) {
        setTail(true);
        setCursor("");
        return;
      }
      setFamousShown(true);
      return;
    }
    // one page at a time, spaced out: panning fast does not flood the server
    if (performance.now() - lastLoad.current < LOAD_GAP_MS) return;
    lastLoad.current = performance.now();
    loading.current = true;
    try {
      const order = tail ? (TAIL_SORT[sort] ?? sort) : sort;
      const after = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
      const res = await fetch(`/api/messages?sort=${order}&limit=${PAGE}&salt=${visitSalt()}${after}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data?.messages) || refreshForNewWall(data.eventId, data.editionNumber)) return;
      addMessages(data.messages as PublicMessage[]);
      setCursor(typeof data.nextCursor === "string" && data.nextCursor ? data.nextCursor : null);
    } catch {
      // try again on the next move
    } finally {
      loading.current = false;
    }
  }, [cursor, addMessages, sort, messages.length, tail, refreshForNewWall]);

  // the rest of the day keeps arriving, page by page, while the visitor is not moving the wall
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!isBusy() && !loading.current && waiting.current.length === 0) void loadMore();
    }, 1600);
    return () => window.clearInterval(timer);
  }, [loadMore]);

  // a short first page (a quiet hour of Rising) fills on from the rest of the day at once
  useEffect(() => {
    if (messages.length < PAGE && (cursor !== null || (!tail && TAIL_SORT[sort]))) {
      lastLoad.current = 0;
      const t = window.setTimeout(() => void loadMore(), 0);
      return () => window.clearTimeout(t);
    }
  }, [messages.length, cursor, tail, sort, loadMore]);

  const committed = useRef<{ layout: WallLayout; dims: typeof dims } | null>(null);

  // switching the order reloads today's sentences in that order and re-centres the wall
  const changeSort = useCallback(async (next: WallSort) => {
    try {
      const res = await fetch(`/api/messages?sort=${next}&limit=${PAGE}&salt=${visitSalt()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data?.messages) || refreshForNewWall(data.eventId, data.editionNumber)) return;
      setNotice(
        data.messages.length === 0
          ? next === "final"
            ? "Nothing yet: the final hour begins one hour before the wall closes."
            : next === "gems"
              ? "No hidden gems yet: a gem needs at least 3 🔥 without being one of the loudest."
              : "Nothing here yet."
          : null,
      );
      setTail(false);
      // Start at the centre of the new order.
      committed.current = null;
      setMessages(data.messages as PublicMessage[]);
      setCursor(typeof data.nextCursor === "string" && data.nextCursor ? data.nextCursor : null);
    } catch {
      // keep the current wall
    }
  }, [refreshForNewWall]);

  // a new mode from the navbar reloads the wall in that order
  const shownSort = useRef<WallSort>("rising");
  useEffect(() => {
    if (shownSort.current === sort) return;
    shownSort.current = sort;
    void changeSort(sort);
  }, [sort, changeSort]);

  const minute = Math.floor(clock.remaining / 60_000);
  const sentences = useMemo<WallSentence[]>(() => {
    const inscriptions: WallSentence[] = messages.map((m) => ({
      id: m.id,
      text: m.text,
      publicNumber: m.publicNumber,
      reactionCount: m.reactionCount,
      author: m.isRemoved ? null : (m.authorName ?? null),
      meta: "",
      href: `/message/${m.publicNumber}`,
      downCount: m.downCount ?? 0,
      views: m.viewCount ?? 0,
      acclaim: m.isRemoved ? 0 : undefined,
    }));
    // on a quiet day, famous words join the wall as real stones (they rank
    // lowest, so they settle towards the edge) so the first view is full
    const area = dims.width > 1 ? (dims.width / startZoom) * (dims.height / startZoom) : 0;
    const want = Math.min(QUIET_DAY, Math.ceil(area / (narrow ? STONE_AREA.narrow : STONE_AREA.wide)) + 6);
    // fixed for the visit (from the first page only), so later pages never
    // swap famous words in and out of the inner courses
    const topUp = famous.slice(0, Math.max(0, want - initialMessages.length)).map((f) => famousStone(f));
    return [...inscriptions, ...topUp];
  }, [messages, famous, dims.width, dims.height, startZoom, narrow, initialMessages.length]);

  // "Your sentence here" lives on the wall's edge, not among the sentences
  const invite = useMemo<WallSentence | null>(() => {
    if (!(writable || clock.phase === "upcoming")) return null;
    return {
        id: "invite",
        text: writable ? "Your sentence here." : "Your sentence, soon.",
        publicNumber: 0,
        reactionCount: 0,
        author: "you",
        meta: writable ? `$1 · ${formatLeft(clock.remaining)} remaining` : `Opens in ${formatLeft(clock.remaining)}`,
        acclaim: 0.6,
        onActivate: writable ? () => setPublishing(true) : undefined,
    };
    // the clock text only needs to change by the minute
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writable, clock.phase, minute]);

  // the wall grows with its stones, and the most important sit in the middle
  // the wall is at least big enough to fill the screen at the starting zoom
  const minWidth = dims.width > 1 ? Math.ceil((dims.width / startZoom) * WALL_REACH) : 0;
  const minHeight = dims.height > 1 ? Math.ceil((dims.height / startZoom) * WALL_REACH) : 0;
  const scale = useMemo(
    () => ({ ...baseScale, width: wallWidthFor(sentences.length, baseScale, narrow, minWidth) }),
    [baseScale, sentences.length, narrow, minWidth],
  );
  const courseGuess = narrow ? 130 : 165;
  // built from the middle: the most answered sentence on a big feature stone
  // spanning several courses, the rest ringing outwards by importance
  // the wall grows in every direction: if a layout comes out taller than its
  // shape (about 1.6:1 wide, 1.25:1 on phones), widen it and lay it out again
  const layout = useMemo(() => {
    const options = {
      seed: "home",
      featureId: sort === "rising" || sort === "hot" ? crownedOf(sentences) ?? undefined : undefined,
      minCourses: Math.max(famousShown ? 11 : 7, Math.ceil(minHeight / courseGuess) + 2),
      span: narrow ? 2 : 3,
      // on a phone the centre stone fits the screen at the starting zoom
      featureMax: narrow ? 400 : undefined,
      edgeSentence: invite,
      // no empty stones: famous words fill any gap a blank stone would take
      fillers: famous.filter((f) => !sentences.some((s) => s.id === `famous-${f.id}`)).map(famousStone),
      // the order the pages arrived in (the server's ranking) is the wall's order:
      // later pages rank lower and settle outside, so nothing inside moves
      rankBy: sort === "random" ? ("random" as const) : ("order" as const),
    };
    const aspect = narrow ? 1.25 : 1.6;
    // the width moves only in coarse steps (×1.5), so loading a few more
    // sentences adds courses above and below and leaves the rest in place
    const base = Math.max(minWidth, 1200);
    const stepped = (w: number) => Math.round(base * Math.pow(1.5, Math.max(0, Math.ceil(Math.log(w / base) / Math.log(1.5) - 0.01))));
    let width = stepped(scale.width);
    let wall = layoutCentredWall(sentences, { ...scale, width }, options);
    for (let i = 0; i < 3 && wall.width / wall.height < aspect * 0.6; i += 1) {
      width = stepped(width * 1.5);
      wall = layoutCentredWall(sentences, { ...scale, width }, options);
    }
    return wall;
  }, [sentences, scale, narrow, famous, famousShown, invite, minHeight, minWidth, courseGuess, sort]);

  const byKey = useMemo(() => new Map(layout.blocks.map((b) => [b.key, b])), [layout]);
  const centreKey = layout.blocks.find((b) => b.fame?.crowned)?.key ?? null;
  const byKeyRef = useRef(byKey);
  useEffect(() => {
    byKeyRef.current = byKey;
  }, [byKey]);

  // ——— pan and zoom ———
  const planeRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View>({ x: 0, y: 0, k: startZoom });
  const [seen, setSeen] = useState<View>({ x: 0, y: 0, k: startZoom });
  const frame = useRef(0);

  const screen = useCallback(() => {
    const el = viewportRef.current;
    return { width: el?.clientWidth ?? 1, height: el?.clientHeight ?? 1 };
  }, [viewportRef]);

  const apply = useCallback(
    (next: View, beforePaint = false) => {
      const s = screen();
      const wall = { width: layout.width, height: layout.height };
      // never zoom out past the point where the wall stops covering the screen,
      // and never drag past its edge: no empty space around the wall
      const minK = coverZoom(wall, s);
      let wanted = next;
      if (next.k < minK) {
        const cx = s.width / 2;
        const cy = s.height / 2;
        const ratio = minK / next.k;
        wanted = { k: minK, x: cx - (cx - next.x) * ratio, y: cy - (cy - next.y) * ratio };
      }
      const clamped = clampPan(wanted, wall, s, 0);
      viewRef.current = clamped;
      window.cancelAnimationFrame(frame.current);
      const draw = () => {
        if (planeRef.current) {
          planeRef.current.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0) scale(${clamped.k})`;
        }
        setSeen(clamped);
      };
      if (beforePaint) draw();
      else {
        frame.current = window.requestAnimationFrame(draw);
        if (nearEdge(clamped, wall, s)) void loadMore();
      }
    },
    [layout.width, layout.height, screen, loadMore],
  );

  // zoom about a point, within the wall's limits. At a limit, a further step
  // that way does nothing at all (the view never drifts or slides).
  const zoomAround = useCallback(
    (factor: number, px: number, py: number) => {
      const v = viewRef.current;
      const floor = Math.max(ZOOM_MIN, coverZoom({ width: layout.width, height: layout.height }, screen()));
      const k = Math.min(ZOOM_MAX, Math.max(floor, v.k * factor));
      if (Math.abs(k - v.k) < 1e-4) return;
      apply(zoomAt(v, k / v.k, px, py));
    },
    [apply, layout.width, layout.height, screen],
  );

  // Commit the new courses and their camera together so there is no intervening frame.
  useLayoutEffect(() => {
    if (dims.width <= 1 || dims.height <= 1) return;
    const previous = committed.current;
    if (previous?.layout === layout && previous.dims === dims) return;
    const centre = centreKey ? byKey.get(centreKey) : undefined;
    const next = previous
      ? preserveWallPosition(viewRef.current, previous.layout.blocks, byKey, previous.dims, dims)
      : centre ? centreOn(centre, dims, startZoom) : { ...viewRef.current, k: startZoom };
    committed.current = { layout, dims };
    apply(next, true);
  }, [apply, byKey, centreKey, dims, layout, startZoom]);

  // the wheel always zooms, anywhere over the wall (its buttons and map
  // included), never scrolls the page; only the search results list scrolls
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = sectionRef.current;
    const el = viewportRef.current;
    if (!root || !el) return;
    function onWheel(e: WheelEvent) {
      const target = e.target as Element | null;
      if (target?.closest(".home-wall-results")) return;
      e.preventDefault();
      markBusy(400);
      const rect = el!.getBoundingClientRect();
      zoomAround(wheelFactor(e.deltaY, e.deltaMode), e.clientX - rect.left, e.clientY - rect.top);
    }
    root.addEventListener("wheel", onWheel, { passive: false });
    // anywhere else on the home page (the navbar, the edges), the wheel and
    // trackpad pinch (ctrl+wheel) must never scroll or zoom the page itself
    function onPageWheel(e: WheelEvent) {
      const target = e.target as Element | null;
      if (root!.contains(target)) return;
      if (target?.closest(".nav-mode-menu, .home-wall-results, .stone-context-menu")) return;
      e.preventDefault();
    }
    window.addEventListener("wheel", onPageWheel, { passive: false });
    return () => {
      root.removeEventListener("wheel", onWheel);
      window.removeEventListener("wheel", onPageWheel);
    };
  }, [viewportRef, zoomAround]);

  // glide to a view (Navigate)
  const glide = useRef(0);
  const glideTo = useCallback(
    (target: View) => {
      const from = viewRef.current;
      const start = performance.now();
      markBusy(900);
      window.cancelAnimationFrame(glide.current);
      const step = (t: number) => {
        const p = Math.min(1, (t - start) / 650);
        apply(lerpView(from, target, p));
        if (p < 1) glide.current = window.requestAnimationFrame(step);
      };
      glide.current = window.requestAnimationFrame(step);
    },
    [apply],
  );

  const gestures = useWallGestures({
    panBy: (dx, dy) => apply({ ...viewRef.current, x: viewRef.current.x + dx, y: viewRef.current.y + dy }),
    zoomAround,
    onStart: () => {
      window.cancelAnimationFrame(glide.current);
      holding.current = true;
    },
    onEnd: () => {
      holding.current = false;
      markBusy(450);
    },
  });

  function zoomBy(factor: number) {
    const s = screen();
    zoomAround(factor, s.width / 2, s.height / 2);
  }

  function home() {
    const centre = centreKey ? byKey.get(centreKey) : null;
    glideTo(centre ? centreOn(centre, screen(), startZoom) : { x: 0, y: 0, k: startZoom });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
      const target = e.target as Element;
      if (showStoneMenu(target)) e.preventDefault();
      return;
    }
    if (e.target !== e.currentTarget) return;
    const step = 90;
    const v = viewRef.current;
    if (e.key === "ArrowLeft") apply({ ...v, x: v.x + step });
    else if (e.key === "ArrowRight") apply({ ...v, x: v.x - step });
    else if (e.key === "ArrowUp") apply({ ...v, y: v.y + step });
    else if (e.key === "ArrowDown") apply({ ...v, y: v.y - step });
    else if (e.key === "+" || e.key === "=") zoomBy(1.2);
    else if (e.key === "-") zoomBy(1 / 1.2);
    else if (e.key === "0") home();
    else return;
    e.preventDefault();
  }

  // a stone outlined on the wall and pinned on the map (search, Random Mode)
  const [pinned, setPinned] = useState<string | null>(null);

  // ——— a stone opened in place ———
  const [opened, setOpened] = useState<{ block: WallBlock; from: DOMRect } | null>(null);
  const openStone = useCallback((block: WallBlock, from: DOMRect) => {
    if (block.sentence && block.sentence.publicNumber > 0) rememberSeen(block.sentence.publicNumber);
    setOpened({ block, from });
  }, [setOpened]);
  const [stoneMenu, setStoneMenu] = useState<{ block: WallBlock; x: number; y: number; trigger: SVGElement } | null>(null);

  function showStoneMenu(target: Element, point?: { x: number; y: number }) {
    const trigger = target.closest<SVGElement>(".engraved-block[data-key]");
    const block = trigger?.dataset.key ? byKey.get(trigger.dataset.key) : undefined;
    if (!trigger || !block?.sentence || holding.current) return false;
    const rect = trigger.getBoundingClientRect();
    setStoneMenu({ block, trigger, x: point?.x ?? rect.left + rect.width / 2, y: point?.y ?? rect.top + rect.height / 2 });
    return true;
  }

  const closeStoneMenu = useCallback((restoreFocus: boolean) => {
    if (restoreFocus) (stoneMenu?.trigger.isConnected ? stoneMenu.trigger : viewportRef.current)?.focus({ preventScroll: true });
    setStoneMenu(null);
  }, [setStoneMenu, stoneMenu, viewportRef]);

  // a large wall draws only the stones near the view (in coarse tiles, so
  // panning redraws rarely); a small wall draws everything
  const cullTile = 900;
  const cullBox = useMemo(() => {
    const k = seen.k || 1;
    const x0 = Math.floor((-seen.x / k - dims.width / k) / cullTile);
    const y0 = Math.floor((-seen.y / k - dims.height / k) / cullTile);
    const x1 = Math.ceil(((-seen.x + dims.width * 2) / k) / cullTile);
    const y1 = Math.ceil(((-seen.y + dims.height * 2) / k) / cullTile);
    return `${x0},${y0},${x1},${y1}`;
  }, [seen.x, seen.y, seen.k, dims.width, dims.height]);
  const culled = useMemo(() => {
    if (layout.blocks.length < 260) return layout;
    const [x0, y0, x1, y1] = cullBox.split(",").map((n) => Number(n) * cullTile);
    return {
      ...layout,
      blocks: layout.blocks.filter((b) => b.x + b.width >= x0! && b.x <= x1! && b.y + b.height >= y0! && b.y <= y1!),
    };
  }, [layout, cullBox]);

  // a found stone (search, Navigate, Random Mode) flashes with light, then lets go
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef(0);
  const flashStone = useCallback((key: string) => {
    setFlash(null);
    window.clearTimeout(flashTimer.current);
    window.requestAnimationFrame(() => setFlash(key));
    flashTimer.current = window.setTimeout(() => setFlash(null), 2600);
  }, []);

  const drawScale = useMemo(() => ({ ...scale, width: layout.width }), [scale, layout.width]);
  const todayRank = useMemo(() => {
    const ranked = [...messages].filter((m) => !m.isRemoved).sort((a, b) => b.reactionCount - a.reactionCount);
    return new Map(ranked.map((m, i) => [m.id, i + 1]));
  }, [messages]);
  // votes and views during a visit update the stone's own counts, not the
  // wall's layout (re-ranking live would move stones under the reader)
  const [live, setLive] = useState(new Map<string, { reactionCount?: number; downCount?: number; viewCount?: number }>());
  const onVoted = useCallback((id: string, change: { reactionCount?: number; downCount?: number; viewCount?: number }) => {
    setLive((current) => new Map(current).set(id, { ...current.get(id), ...change }));
  }, []);
  const withLive = (block: WallBlock): WallBlock => {
    const s = block.sentence;
    const l = s ? live.get(s.id) : undefined;
    if (!s || !l) return block;
    return {
      ...block,
      sentence: {
        ...s,
        reactionCount: l.reactionCount ?? s.reactionCount,
        downCount: l.downCount ?? s.downCount,
        views: l.viewCount ?? s.views,
      },
    };
  };

  // ——— search: find a stone, pin it on the map, or navigate to it ———
  const [searchOpen, setSearchOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [query, setQuery] = useState("");
  const results = useMemo(
    () => (query.trim().length >= 2 ? layout.blocks.filter((b) => b.sentence && matchesQuery(b.sentence, query)).slice(0, 8) : []),
    [layout.blocks, query],
  );

  // also ask the server, so a sentence not loaded yet can still be found
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) return;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/messages?q=${encodeURIComponent(q)}&limit=12`, { cache: "no-store" });
        const data = await res.json();
        if (res.ok && Array.isArray(data?.messages) && !refreshForNewWall(data.eventId, data.editionNumber)) addMessages(data.messages as PublicMessage[]);
      } catch {
        // the loaded wall is still searchable
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query, addMessages, refreshForNewWall]);


  function navigateTo(block: WallBlock) {
    setPinned(block.key);
    glideTo(centreOn(block, screen(), Math.max(viewRef.current.k, narrow ? 1 : 1.15)));
    window.setTimeout(() => flashStone(block.key), 650);
  }

  async function runStoneMenu(action: StoneMenuAction) {
    if (!stoneMenu) return;
    const { block, trigger } = stoneMenu;
    const sentence = block.sentence!;
    closeStoneMenu(true);
    if (action === "center") {
      navigateTo(byKey.get(block.key) ?? block);
    } else if (action === "open") {
      if (sentence.onActivate) sentence.onActivate();
      else openStone(block, trigger.getBoundingClientRect());
    } else {
      try {
        await navigator.clipboard.writeText(sentence.author ? `${sentence.text} — ${sentence.author}` : sentence.text);
        setNotice("Inscription copied.");
      } catch {
        setNotice("The inscription could not be copied.");
      }
    }
  }

  // ——— the map ———
  const mapScale = MAP_WIDTH / layout.width;
  const mapHeight = Math.max(60, Math.round(layout.height * mapScale));
  const viewBox = {
    x: (-seen.x / seen.k) * mapScale,
    y: (-seen.y / seen.k) * mapScale,
    w: (dims.width / seen.k) * mapScale,
    h: (dims.height / seen.k) * mapScale,
  };
  const crownKey = layout.blocks.find((b) => b.fame?.crowned)?.key ?? null;

  // the map: click a place to glide there, or drag the view window around
  const mapDrag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null);
  function mapPoint(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      u: ((e.clientX - rect.left) / rect.width) * layout.width,
      w: ((e.clientY - rect.top) / rect.height) * layout.height,
    };
  }
  function onMapDown(e: React.PointerEvent<SVGSVGElement>) {
    const { u, w } = mapPoint(e);
    const s = screen();
    const v = viewRef.current;
    // the wall point at the middle of the screen now
    const cu = (s.width / 2 - v.x) / v.k;
    const cw = (s.height / 2 - v.y) / v.k;
    const halfW = s.width / 2 / v.k;
    const halfH = s.height / 2 / v.k;
    const inside = Math.abs(u - cu) <= halfW && Math.abs(w - cw) <= halfH;
    // grabbing the window keeps the grab point; grabbing elsewhere centres there
    mapDrag.current = { dx: inside ? cu - u : 0, dy: inside ? cw - w : 0, moved: false };
    holding.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!inside) apply(centreOn({ x: u, y: w, width: 0, height: 0 }, s, v.k));
  }
  function onMapMove(e: React.PointerEvent<SVGSVGElement>) {
    const drag = mapDrag.current;
    if (!drag) return;
    drag.moved = true;
    const { u, w } = mapPoint(e);
    apply(centreOn({ x: u + drag.dx, y: w + drag.dy, width: 0, height: 0 }, screen(), viewRef.current.k));
  }
  function onMapUp(e: React.PointerEvent<SVGSVGElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    mapDrag.current = null;
    holding.current = false;
    markBusy(450);
  }

  return (
    <section ref={sectionRef} className="home-wall" aria-label="The Wall">
      <h1 className="sr-only">{wallTitle(view)} · {formatWallEdition(view.editionNumber)}</h1>
      {view.themeQuestion ? <p className="sr-only">{view.themeQuestion}</p> : null}
      <div
        ref={viewportRef}
        className="home-wall-viewport"
        tabIndex={0}
        aria-label="Drag to explore the wall. Scroll or pinch to zoom. Arrow keys move, plus and minus zoom, 0 goes back to the middle."
        {...gestures}
        onContextMenu={(e) => {
          const point = e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : undefined;
          if (showStoneMenu(e.target as Element, point)) e.preventDefault();
        }}
        onKeyDown={onKeyDown}
      >
        <div ref={planeRef} className="home-wall-plane" style={{ width: layout.width, height: layout.height }}>
          <WallSvg
            layout={culled}
            scale={drawScale}
            id="home"
            variant="wide"
            highlightKey={flash}
            onOpen={openStone}
            hasStoneMenu
          />
        </div>
        <HomeWallLight />
      </div>

      <div className={searchOpen ? "home-wall-search is-open" : "home-wall-search"} role="search">
        {searchOpen ? (
          <>
            <div className="home-wall-search-bar">
              <label className="sr-only" htmlFor="wall-search">
                Search the wall
              </label>
              <input
                id="wall-search"
                type="search"
                className="home-wall-search-input"
                placeholder="Search the wall…"
                value={query}
                autoComplete="off"
                autoFocus
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!e.target.value) setPinned(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setSearchOpen(false);
                }}
              />
              <button type="button" className="home-wall-fold" aria-label="Close search" onClick={() => setSearchOpen(false)}>
                ×
              </button>
            </div>
            {query.trim().length >= 2 ? (
              <ul className="home-wall-results" aria-label="Search results">
                {results.length === 0 ? <li className="home-wall-result is-empty">No stone says that yet.</li> : null}
                {results.map((block) => (
                  <li key={block.key} className={pinned === block.key ? "home-wall-result is-pinned" : "home-wall-result"}>
                    <p className="home-wall-result-text">“{block.sentence!.text}”</p>
                    <p className="home-wall-result-author">
                      {block.sentence!.author ? `— ${block.sentence!.author}` : "Anonymous"}
                    </p>
                    <div className="home-wall-result-actions">
                      <button
                        type="button"
                        onClick={() => {
                          setPinned(block.key);
                          setMapOpen(true);
                          flashStone(block.key);
                        }}
                      >
                        On the map
                      </button>
                      <button type="button" className="is-go" onClick={() => navigateTo(block)}>
                        Navigate
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <button type="button" className="home-wall-fold-open" aria-label="Search the wall" onClick={() => setSearchOpen(true)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
              <line x1="15" y1="15" x2="20.5" y2="20.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      {notice ? (
        <p className="home-wall-notice" role="status">
          {notice}
          <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)}>
            ×
          </button>
        </p>
      ) : null}


      <div className={mapOpen ? "home-wall-map is-open" : "home-wall-map"}>
        {mapOpen ? (
          <>
            <button type="button" className="home-wall-fold" aria-label="Close the map" onClick={() => setMapOpen(false)}>
              ×
            </button>
            <svg
              viewBox={`0 0 ${MAP_WIDTH} ${mapHeight}`}
              width={MAP_WIDTH}
              height={mapHeight}
              onPointerDown={onMapDown}
              onPointerMove={onMapMove}
              onPointerUp={onMapUp}
              onPointerCancel={onMapUp}
              className="home-wall-map-svg"
              role="img"
              aria-label="Map of the wall. Click a place to go there, or drag the view window."
            >
              <rect width={MAP_WIDTH} height={mapHeight} className="map-joint" />
              {layout.blocks.map((b) => (
                <rect
                  key={b.key}
                  x={b.x * mapScale + 0.4}
                  y={b.y * mapScale + 0.4}
                  width={Math.max(0.5, b.width * mapScale - 0.8)}
                  height={Math.max(0.5, b.height * mapScale - 0.8)}
                  className={`${b.key === crownKey ? "map-stone is-crown" : b.sentence ? "map-stone" : "map-stone is-blank"}${b.key === flash ? " is-found" : ""}`}
                />
              ))}
              <rect x={viewBox.x} y={viewBox.y} width={viewBox.w} height={viewBox.h} className="map-view" />
              {pinned && byKey.get(pinned) ? (
                <g className={pinned === flash ? "map-pin is-flashing" : "map-pin"}>
                  <circle
                    cx={(byKey.get(pinned)!.x + byKey.get(pinned)!.width / 2) * mapScale}
                    cy={(byKey.get(pinned)!.y + byKey.get(pinned)!.height / 2) * mapScale}
                    r={4}
                  />
                </g>
              ) : null}
            </svg>
          </>
        ) : (
          <button type="button" className="home-wall-fold-open" aria-label="Show the map of the wall" onClick={() => setMapOpen(true)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              <path d="M9 4v14M15 6v14" fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </button>
        )}
      </div>

      <div className="home-wall-zoom" role="group" aria-label="Zoom">
        <button type="button" onClick={() => zoomBy(1.25)} disabled={seen.k >= ZOOM_MAX} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={home} aria-label="Back to the middle">
          ⌂
        </button>
        <button
          type="button"
          onClick={() => zoomBy(0.8)}
          disabled={seen.k <= Math.max(ZOOM_MIN, coverZoom({ width: layout.width, height: layout.height }, dims)) + 0.001}
          aria-label="Zoom out"
        >
          −
        </button>
      </div>

      {stoneMenu ? (
        <StoneContextMenu
          x={stoneMenu.x}
          y={stoneMenu.y}
          invitation={Boolean(stoneMenu.block.sentence?.onActivate)}
          onAction={(action) => void runStoneMenu(action)}
          onDismiss={closeStoneMenu}
        />
      ) : null}

      {opened ? (
        <StoneModal
          key={opened.block.key}
          block={withLive(opened.block)}
          from={opened.from}
          context={{
            rank: todayRank.get(opened.block.sentence!.id) ?? null,
            total: messages.length,
            votable: writable && todayRank.has(opened.block.sentence!.id),
          }}
          onClose={() => setOpened(null)}
          onVoted={onVoted}
        />
      ) : null}

      <PublishDialog
        open={publishing}
        onOpenChange={setPublishing}
        enabled={writable}
        endsAt={view.endsAt}
        serverNow={serverNow}
        editionNumber={editionNumberOf(view)}
      />
    </section>
  );
}
