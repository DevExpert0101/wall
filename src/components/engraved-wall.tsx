"use client";

import { engraveCut } from "@/components/engrave-filters";
import { memo, useRef, useState, type FocusEvent, type PointerEvent } from "react";
import {
  DESKTOP_SCALE,
  layoutEngravedWall,
  MOBILE_SCALE,
  type WallBlock,
  type WallLayout,
  type WallScale,
  type WallSentence,
} from "@/lib/wall/engraved-layout";
import { formatCount, formatPublicNumber } from "@/lib/utils";

/**
 * An ancient wall drawn in SVG: courses of hand-cut stone, one sentence engraved
 * in each block. The stones are lit (a relief filter turns each shape into a
 * domed, rough, mottled face); hovering a stone pours sunlight or moonlight onto
 * it where the pointer is. Gilded blocks hold the day's leader or a Victor; blank
 * stones keep the wall whole on a quiet day. Two layouts (wide and narrow) are
 * drawn and CSS shows the one that fits; the hidden one leaves the a11y tree.
 */
export function EngravedWall({
  sentences,
  label,
  idPrefix = "wall",
  minCourses = 2,
  onOpen,
}: {
  sentences: WallSentence[];
  label: string;
  idPrefix?: string;
  minCourses?: number;
  onOpen?: (block: WallBlock, from: DOMRect) => void;
}) {
  const wide = layoutEngravedWall(sentences, DESKTOP_SCALE, { minCourses });
  const narrow = layoutEngravedWall(sentences, MOBILE_SCALE, { minCourses });
  return (
    <div className="engraved-wall" role="region" aria-label={label}>
      <WallSvg layout={wide} scale={DESKTOP_SCALE} id={`${idPrefix}-wide`} variant="wide" onOpen={onOpen} />
      <WallSvg layout={narrow} scale={MOBILE_SCALE} id={`${idPrefix}-narrow`} variant="narrow" onOpen={onOpen} />
    </div>
  );
}

type Light = { key: string; x: number; y: number } | null;

function pointsOf(block: WallBlock) {
  return block.points.map((p) => p.join(",")).join(" ");
}


/** A tiny seeded PRNG, so a stone's cracks never move. */
function seeded(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type CrackStroke = {
  d: string;
  /** stroke width in wall units */
  w: number;
  /** "gap" is the stone's own colour (it breaks the letters), "core" the faint dark line */
  kind: "gap" | "core";
  opacity: number;
};

/** A smooth path through points (Catmull-Rom as cubic Béziers). */
function smooth(points: [number, number][]): string {
  if (points.length < 2) return "";
  const f = (n: number) => n.toFixed(1);
  let d = `M${f(points[0]![0])},${f(points[0]![1])}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0]!)},${f(c1[1]!)} ${f(c2[0]!)},${f(c2[1]!)} ${f(p2[0])},${f(p2[1])}`;
  }
  return d;
}

/**
 * Weathering, drawn like an etching: fine hairline cracks that start at a
 * stone's edge, taper as they wander in, sometimes branch, and now and then a
 * little crazing near a corner. They cross the engraving, so letters look
 * worn where the stone aged. Light, varied, deterministic per stone.
 */
/** Stone faces: four photographic types, each at three offsets (12 patterns, 1200 px tiles). */
export const FACE_PATTERNS = 12;
const FACE_TILE = 1200;

function facePattern(n: number): { kind: number; ox: number; oy: number } {
  return { kind: n % 4, ox: (n * 397) % FACE_TILE, oy: (n * 233) % FACE_TILE };
}

/** Which face pattern a stone uses: fixed by its tone, so it never changes. */
export function faceIndex(block: Pick<WallBlock, "tone">): number {
  return Math.floor(block.tone * FACE_PATTERNS) % FACE_PATTERNS;
}

/**
 * The exact piece of stone a block shows, so a close-up can show the same face:
 * its stone type, and where the block's corner sits within the 1200 px tile.
 */
export function faceOf(block: Pick<WallBlock, "tone" | "x" | "y">): { kind: number; tile: number; u: number; v: number } {
  const { kind, ox, oy } = facePattern(faceIndex(block));
  const mod = (a: number) => ((a % FACE_TILE) + FACE_TILE) % FACE_TILE;
  return { kind, tile: FACE_TILE, u: mod(block.x - ox), v: mod(block.y - oy) };
}

/** The most extra cracks thumbs-downs can add to one stone. */
export const MAX_DOWN_CRACKS = 4;

export function crackPaths(block: WallBlock): CrackStroke[] {
  const r = seeded(`crack:${block.key}`);
  const out: CrackStroke[] = [];
  const inside = (x: number, y: number): [number, number] => [
    Math.min(block.x + block.width - 3, Math.max(block.x + 3, x)),
    Math.min(block.y + block.height - 3, Math.max(block.y + 3, y)),
  ];

  const walk = (x: number, y: number, angle: number, length: number, wiggle: number) => {
    const pts: [number, number][] = [inside(x, y)];
    let walked = 0;
    let a = angle;
    while (walked < length) {
      const step = 6 + r() * 10;
      a += (r() - 0.5) * wiggle;
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
      walked += step;
      pts.push(inside(x, y));
    }
    return pts;
  };

  // a tapering line: three overlapping lengths, each thinner and fainter
  const taper = (pts: [number, number][], width: number, strength: number) => {
    const cuts = [1, 0.66, 0.36];
    cuts.forEach((cut, i) => {
      const part = pts.slice(0, Math.max(2, Math.round(pts.length * cut)));
      const d = smooth(part);
      const w = width * (0.45 + i * 0.3);
      out.push({ d, w: w * 1.8, kind: "gap", opacity: 0.22 * strength });
      out.push({ d, w: w * 0.5, kind: "core", opacity: (0.1 + 0.06 * i) * strength });
    });
  };

  // thumbs-down weather a stone: each doubling of 👎 adds a crack, at most 4 more,
  // so a disliked sentence looks worn but can always still be read
  const downs = Math.max(0, block.sentence?.downCount ?? 0);
  const weathering = Math.min(MAX_DOWN_CRACKS, Math.round(Math.log2(downs + 1) * 1.3));
  if (r() < 0.58 || weathering > 0) {
    const mains = (r() > 0.65 ? 2 : 1) + weathering;
    for (let n = 0; n < mains; n += 1) {
      const edge = Math.floor(r() * 4); // 0 top, 1 bottom, 2 left, 3 right
      const x =
        edge === 2 ? block.x + 3 : edge === 3 ? block.x + block.width - 3 : block.x + block.width * (0.1 + r() * 0.8);
      const y =
        edge === 0 ? block.y + 3 : edge === 1 ? block.y + block.height - 3 : block.y + block.height * (0.15 + r() * 0.7);
      const angle =
        edge === 0 ? Math.PI / 2 : edge === 1 ? -Math.PI / 2 : edge === 2 ? 0 : Math.PI;
      const length = Math.min(block.width, block.height * 1.6) * (0.3 + r() * 0.45);
      const strength = 0.7 + r() * 0.6;
      const main = walk(x, y, angle + (r() - 0.5) * 0.9, length, 0.7);
      taper(main, 0.9 + r() * 0.6, strength);
      // a branch or two, thinner, splitting off the main crack
      const branches = r() > 0.45 ? 1 + Math.floor(r() * 2) : 0;
      for (let b = 0; b < branches; b += 1) {
        const from = main[Math.max(1, Math.floor(main.length * (0.25 + r() * 0.5)))]!;
        const twig = walk(from[0], from[1], angle + (r() > 0.5 ? 1 : -1) * (0.6 + r() * 0.7), length * (0.25 + r() * 0.3), 0.9);
        taper(twig, 0.5 + r() * 0.3, strength * 0.8);
      }
    }
  }

  // now and then, fine crazing in a corner
  if (r() < 0.22) {
    const cx = block.x + (r() > 0.5 ? block.width - 18 - r() * 30 : 18 + r() * 30);
    const cy = block.y + (r() > 0.5 ? block.height - 14 - r() * 20 : 14 + r() * 20);
    const hairs = 3 + Math.floor(r() * 3);
    for (let h = 0; h < hairs; h += 1) {
      const pts = walk(cx + (r() - 0.5) * 16, cy + (r() - 0.5) * 12, r() * Math.PI * 2, 10 + r() * 16, 1.2);
      out.push({ d: smooth(pts), w: 0.35, kind: "core", opacity: 0.14 + r() * 0.08 });
    }
  }
  return out;
}

function WallSvgInner({
  layout,
  scale,
  id,
  variant,
  highlightKey = null,
  onOpen,
  hasStoneMenu = false,
}: {
  layout: WallLayout;
  scale: WallScale;
  id: string;
  variant: "wide" | "narrow";
  /** a stone to outline, e.g. one found by search */
  highlightKey?: string | null;
  /** open a stone in place (the home wall's modal) instead of following its link */
  onOpen?: (block: WallBlock, from: DOMRect) => void;
  hasStoneMenu?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [light, setLight] = useState<Light>(null);

  function toSvg(clientX: number, clientY: number) {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: point.x, y: point.y };
  }

  function onMove(event: PointerEvent<Element>, block: WallBlock) {
    const at = toSvg(event.clientX, event.clientY);
    if (at) setLight({ key: block.key, ...at });
  }

  function onFocus(_event: FocusEvent<Element>, block: WallBlock) {
    setLight({ key: block.key, x: block.x + block.width / 2, y: block.y + block.height / 2 });
  }

  return (
    <svg
      ref={svgRef}
      className={`engraved-wall-svg is-${variant}`}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      preserveAspectRatio="xMidYMin meet"
      style={{ ["--engrave-size" as string]: `${scale.fontSize}px`, ["--engrave-line" as string]: `${scale.lineHeight}px` }}
      onPointerLeave={() => setLight(null)}
    >
      <defs>
        {/*
          Each stone uses a photographic face (scripts/build-stone-faces.py).
          Both color grades use the same face and origin at each offset.
          The relief filter only rounds and wears the edges: the stones' own
          silhouettes, blurred, become a bevel lit from the sun or the moon.
        */}
        {/* Four photographic faces at three shared offsets. */}
        {Array.from({ length: FACE_PATTERNS }, (_, n) => n).map((n) => {
          const { kind, ox, oy } = facePattern(n);
          const suffix = kind === 0 ? "" : `-${kind}`;
          return (
            <pattern
              key={n}
              id={`${id}-face-${n}`}
              patternUnits="userSpaceOnUse"
              width="1200"
              height="1200"
              patternTransform={`translate(${ox} ${oy})`}
            >
              <image href={`/stone-face-sun${suffix}.webp`} width="1200" height="1200" className="stone-face-sun" />
              <image href={`/stone-face-moon${suffix}.webp`} width="1200" height="1200" className="stone-face-moon" />
            </pattern>
          );
        })}
        <filter id={`${id}-relief`} x="-2%" y="-2%" width="104%" height="104%" colorInterpolationFilters="sRGB">
          {/* rampart blocks: a broad rock-faced bulge, plus a crisp worn arris at the edge */}
          <feGaussianBlur in="SourceAlpha" stdDeviation={variant === "wide" ? 16 : 10} result="boss" />
          <feGaussianBlur in="SourceAlpha" stdDeviation={variant === "wide" ? 3 : 2} result="arris" />
          <feComposite in="boss" in2="arris" operator="arithmetic" k1="0" k2="0.65" k3="0.45" k4="0" result="dome" />
          <feDiffuseLighting in="dome" surfaceScale="7" diffuseConstant="1.05" result="diffuse" className="wall-light">
            <feDistantLight azimuth="225" elevation="55" />
          </feDiffuseLighting>
          <feSpecularLighting in="dome" surfaceScale="7" specularConstant="0.3" specularExponent="14" result="spec" className="wall-light">
            <feDistantLight azimuth="225" elevation="55" />
          </feSpecularLighting>
          <feComposite in="diffuse" in2="SourceGraphic" operator="arithmetic" k1="1.18" k2="0" k3="0" k4="0" result="lit0" />
          {/* centuries of grime settle along a stone's worn edges */}
          <feGaussianBlur in="SourceAlpha" stdDeviation={variant === "wide" ? 12 : 8} result="edgeWear" />
          <feComposite in="lit0" in2="edgeWear" operator="arithmetic" k1="0.42" k2="0.7" k3="0" k4="0" result="lit" />
          <feComposite in="lit" in2="spec" operator="arithmetic" k1="0" k2="1" k3="0.4" k4="0" result="final" />
          <feComposite in="final" in2="SourceAlpha" operator="in" />
        </filter>
        <linearGradient id={`${id}-mortar`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.07" />
          <stop offset="0.5" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.25" />
        </linearGradient>
        <radialGradient id={`${id}-aura`}>
          <stop offset="0" stopColor="var(--aura-core)" stopOpacity="0.9" />
          <stop offset="0.55" stopColor="var(--aura-core)" stopOpacity="0.25" />
          <stop offset="1" stopColor="var(--aura-core)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="var(--stone-glow)" style={{ stopOpacity: "var(--stone-glow-strength)" }} />
          <stop offset="0.5" stopColor="var(--stone-glow)" style={{ stopOpacity: "calc(var(--stone-glow-strength) * 0.35)" }} />
          <stop offset="1" stopColor="var(--stone-glow)" stopOpacity="0" />
        </radialGradient>
        {layout.blocks.map((block) => (
          <clipPath key={block.key} id={`${id}-clip-${block.key}`}>
            <polygon points={pointsOf(block)} />
          </clipPath>
        ))}
      </defs>

      {/* mortar: the stone's own grain, darkened, with a soft fall of light */}
      <rect width={layout.width} height={layout.height} rx="8" fill={`url(#${id}-face-4)`} />
      <rect width={layout.width} height={layout.height} rx="8" fill="var(--mortar-base)" opacity="0.88" />
      <rect width={layout.width} height={layout.height} rx="8" fill={`url(#${id}-mortar)`} />

      <g filter={`url(#${id}-relief)`}>
        {layout.blocks.map((block) => (
          <g key={block.key} className={light?.key === block.key ? "stone is-lit" : "stone"}>
            {/* each stone keeps its own type: chosen from its tone, not its position */}
            <polygon points={pointsOf(block)} fill={`url(#${id}-face-${faceIndex(block)})`} />
            <polygon points={pointsOf(block)} fill="var(--wall-stone-b)" opacity={(block.tone * 0.3).toFixed(2)} />
          </g>
        ))}
      </g>

      {layout.blocks.map((block) => {
        const sentence = block.sentence;
        const lit = light?.key === block.key;
        const found = highlightKey === block.key ? " is-found" : "";
        const face = (
          <>
            {block.fame?.crowned || block.fame?.tall ? (
              <g clipPath={`url(#${id}-clip-${block.key})`} aria-hidden="true">
                <polygon points={pointsOf(block)} className="stone-sunburn" />
              </g>
            ) : null}
            <polygon points={pointsOf(block)} className="engraved-edge" />
            {sentence ? (
              <foreignObject x={block.text.x} y={block.text.y} width={block.text.width} height={block.text.height}>
                <div
                  data-cut={engraveCut(scale.fontSize * (block.fame?.size ?? 1))}
                  className={[
                    "engraved-cell",
                    sentence.gilded ? "is-gilded" : "",
                    block.fame?.crowned ? "is-crowned" : "",
                    block.fame?.crowned || block.fame?.tall ? "is-famous" : "",
                    sentence.onActivate ? "is-invite" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  data-acclaim={block.fame?.acclaim ?? 0}
                  data-style={sentence.style ?? "classic"}
                  data-fame-step={block.fame?.step ?? 0}
                  style={{
                    ["--acclaim" as string]: String(block.fame?.acclaim ?? 0),
                    ["--engrave-size" as string]: `${(scale.fontSize * (block.fame?.size ?? 1)).toFixed(1)}px`,
                    ["--engrave-line" as string]: `${(scale.lineHeight * (block.fame?.size ?? 1)).toFixed(1)}px`,
                  }}
                >
                  <p className="engraved-text">{sentence.text}</p>
                  <div className="engraved-foot">
                    {sentence.meta === "" ? (
                      <span />
                    ) : (
                      <p className="engraved-meta">
                        {sentence.meta ??
                          `${formatPublicNumber(sentence.publicNumber)} · ${formatCount(sentence.reactionCount)} 🔥`}
                      </p>
                    )}
                    <p className={sentence.author ? "engraved-author" : "engraved-author is-anonymous"}>
                      {sentence.author ? `— ${sentence.author}` : "Anonymous"}
                    </p>
                  </div>
                </div>
              </foreignObject>
            ) : null}
            <g className="stone-crack" aria-hidden="true">
              {crackPaths(block).map((c, i) => (
                <path
                  key={i}
                  d={c.d}
                  className={c.kind === "gap" ? "stone-crack-gap" : "stone-crack-core"}
                  strokeWidth={c.w.toFixed(2)}
                  strokeOpacity={c.opacity.toFixed(2)}
                />
              ))}
            </g>
          </>
        );
        const interactive = {
          onPointerMove: (event: PointerEvent<Element>) => onMove(event, block),
          onPointerEnter: (event: PointerEvent<Element>) => onMove(event, block),
        };
        if (sentence?.onActivate) {
          const activate = sentence.onActivate;
          return (
            <g
              key={block.key}
              role="button"
              tabIndex={0}
              aria-label={sentence.text}
              aria-haspopup={hasStoneMenu ? "menu" : undefined}
              className={`engraved-block is-invite${lit ? " is-lit" : ""}${found}`}
              data-key={block.key}
              onClick={() => activate()}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  activate();
                }
              }}
              onFocus={(event) => onFocus(event, block)}
              onBlur={() => setLight(null)}
              {...interactive}
            >
              {face}
            </g>
          );
        }
        if (sentence && onOpen) {
          const open = (el: Element) => onOpen(block, el.getBoundingClientRect());
          return (
            <g
              key={block.key}
              role="button"
              tabIndex={0}
              aria-label={`${sentence.text}${sentence.author ? `, by ${sentence.author}` : ""}. Open this stone.`}
              aria-haspopup={hasStoneMenu ? "menu" : undefined}
              className={`engraved-block is-openable${lit ? " is-lit" : ""}${found}`}
              data-key={block.key}
              onClick={(event) => open(event.currentTarget)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  open(event.currentTarget);
                }
              }}
              onFocus={(event) => onFocus(event, block)}
              onBlur={() => setLight(null)}
              {...interactive}
            >
              {face}
            </g>
          );
        }
        if (sentence?.href) {
          return (
            <a
              key={block.key}
              href={sentence.href}
              className={`engraved-block${lit ? " is-lit" : ""}${found}`}
              data-key={block.key}
              onFocus={(event) => onFocus(event, block)}
              onBlur={() => setLight(null)}
              {...interactive}
            >
              {face}
            </a>
          );
        }
        return (
          <g
            key={block.key}
            className={`${sentence ? "engraved-block" : "engraved-block is-blank"}${lit ? " is-lit" : ""}${found}`}
            data-key={block.key}
            aria-hidden={sentence ? undefined : true}
            {...interactive}
          >
            {face}
          </g>
        );
      })}
    </svg>
  );
}

/** The wall only redraws when its stones, size, highlight or handler change (not on every clock tick). */
export const WallSvg = memo(WallSvgInner);
