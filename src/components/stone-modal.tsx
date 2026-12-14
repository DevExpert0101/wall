"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HistoricalVotes } from "@/components/historical-votes";
import { StoneVoteButton } from "@/components/stone-vote-button";
import { hasLocalReaction, reactionIdempotencyKey, rememberLocalReaction } from "@/lib/reactions/local";
import { formatCount, formatPublicNumber } from "@/lib/utils";
import { faceOf } from "@/components/engraved-wall";
import type { WallBlock } from "@/lib/wall/engraved-layout";

const DOWN_KEY = "thewall:down:";

function hasLocalDown(id: string): boolean {
  try {
    return localStorage.getItem(DOWN_KEY + id) === "1";
  } catch {
    return false;
  }
}

function rememberLocalDown(id: string) {
  try {
    localStorage.setItem(DOWN_KEY + id, "1");
  } catch {
    // private browsing
  }
}

export type StoneModalContext = {
  /** this sentence's place among today's, by 🔥 (1 = leading), when it is one of today's */
  rank: number | null;
  /** how many sentences are on today's wall */
  total: number;
  /** Can receive votes for the current edition. */
  votable: boolean;
};

type Stage = "from" | "open" | "closing";

/** Five steps of fame as filled and empty marks. */
function FameMarks({ step }: { step: number }) {
  return (
    <span className="stone-modal-marks" aria-label={`Fame ${step + 1} of 5`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className={i <= step ? "is-on" : undefined} aria-hidden="true">
          ◆
        </span>
      ))}
    </span>
  );
}

/** The border and inset shadows follow the texture's clipped alpha. */
function StoneEdgeFilter() {
  return (
    <svg width="0" height="0" focusable="false" aria-hidden="true">
      <defs>
        <filter id="stone-modal-edge" colorInterpolationFilters="sRGB">
          <feMorphology in="SourceAlpha" operator="erode" radius="1" result="inside" />
          <feComposite in="SourceAlpha" in2="inside" operator="out" result="border" />
          <feFlood floodColor="#090604" floodOpacity="0.44" result="borderInk" />
          <feComposite in="borderInk" in2="border" operator="in" result="borderLine" />
          <feOffset in="SourceAlpha" dx="4" dy="5" result="lightShift" />
          <feGaussianBlur in="lightShift" stdDeviation="3" result="lightSoft" />
          <feComposite in="SourceAlpha" in2="lightSoft" operator="out" result="litEdge" />
          <feFlood style={{ floodColor: "var(--wall-light-color)" }} floodOpacity="0.58" result="lightInk" />
          <feComposite in="lightInk" in2="litEdge" operator="in" result="rimLight" />
          <feOffset in="SourceAlpha" dx="-8" dy="-10" result="shadowShift" />
          <feGaussianBlur in="shadowShift" stdDeviation="5.5" result="shadowSoft" />
          <feComposite in="SourceAlpha" in2="shadowSoft" operator="out" result="darkEdge" />
          <feFlood floodColor="#0d0906" floodOpacity="0.72" result="shadowInk" />
          <feComposite in="shadowInk" in2="darkEdge" operator="in" result="rimShadow" />
          <feMerge>
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="rimLight" />
            <feMergeNode in="rimShadow" />
            <feMergeNode in="borderLine" />
          </feMerge>
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
      </defs>
    </svg>
  );
}

/** The same grazing light illuminates the stone and the recessed gold. */
function StoneInscriptionLight() {
  return (
    <svg
      className="stone-modal-inscription-light"
      viewBox="0 0 800 420"
      preserveAspectRatio="none"
      focusable="false"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="stone-inscription-beam" gradientUnits="userSpaceOnUse" x1="34" y1="0" x2="610" y2="351">
          <stop offset="0" stopColor="#ffe0a6" stopOpacity="0.62" />
          <stop offset="0.48" stopColor="#ffd58d" stopOpacity="0.38" />
          <stop offset="1" stopColor="#ffd58d" stopOpacity="0" />
        </linearGradient>
        <filter id="stone-inscription-penumbra" x="-14%" y="-30%" width="128%" height="160%">
          <feGaussianBlur stdDeviation="13" />
        </filter>
        <filter id="stone-inscription-sunlight" x="-26%" y="-50%" width="152%" height="200%" colorInterpolationFilters="sRGB">
          {/* Invert the glyph height so light falls into a cut instead of onto a raised letter. */}
          <feGaussianBlur in="SourceAlpha" stdDeviation="0.85" result="softCut" />
          <feComponentTransfer in="softCut" result="recess">
            <feFuncA type="table" tableValues="1 0" />
          </feComponentTransfer>
          <feDiffuseLighting in="recess" surfaceScale="4.5" diffuseConstant="1.12" lightingColor="#fff2d6" result="diffuse">
            <feDistantLight azimuth="225" elevation="61" />
          </feDiffuseLighting>
          <feComposite in="diffuse" in2="SourceGraphic" operator="arithmetic" k1="0.76" k3="0.35" result="litGold" />
          <feComposite in="litGold" in2="SourceAlpha" operator="in" result="engraving" />

          <feSpecularLighting in="recess" surfaceScale="4.5" specularConstant="1.12" specularExponent="18" lightingColor="#ffebba" result="reflection">
            <feSpotLight x="42" y="-62" z="155" pointsAtX="280" pointsAtY="122" pointsAtZ="0" specularExponent="3" limitingConeAngle="51" />
          </feSpecularLighting>
          <feComposite in="reflection" in2="SourceAlpha" operator="in" result="facets" />
          <feGaussianBlur in="facets" stdDeviation="4.5" result="scatter" />
          <feFlood floodColor="#e99a33" floodOpacity="0.38" result="bouncedLight" />
          <feComposite in="bouncedLight" in2="scatter" operator="in" result="spill" />

          <feMerge>
            <feMergeNode in="spill" />
            <feMergeNode in="engraving" />
            <feMergeNode in="facets" />
          </feMerge>
        </filter>
      </defs>
      <path
        d="M-58 -28H198L736 354 594 363 385 255 220 166-58 73Z"
        fill="url(#stone-inscription-beam)"
        filter="url(#stone-inscription-penumbra)"
      />
    </svg>
  );
}

/**
 * A stone opened in place: it rises from where it sits on the wall and grows
 * to the middle of the screen; 👍 and 👎 fade in once it has arrived, and
 * fade out before it sinks back. Escape, the backdrop, or × close it.
 */
export function StoneModal({
  block,
  from,
  context = { rank: null, total: 0, votable: false },
  linkLabel,
  onClose,
  onVoted,
}: {
  block: WallBlock;
  from: DOMRect;
  context?: StoneModalContext;
  linkLabel?: string;
  onClose: () => void;
  onVoted?: (id: string, change: { reactionCount?: number; downCount?: number; viewCount?: number }) => void;
}) {
  const sentence = block.sentence!;
  const slabRef = useRef<HTMLDivElement>(null);
  const stoneRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage>("from");
  const [fire, setFire] = useState(sentence.reactionCount);
  const [downs, setDowns] = useState(sentence.downCount ?? 0);
  const [views, setViews] = useState(sentence.views ?? 0);
  const [firedLocal, setFiredLocal] = useState(false);
  const [downLocal, setDownLocal] = useState(false);
  const [pending, setPending] = useState<"fire" | "down" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // what this visitor already did lives in localStorage (client only)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from local store
    setFiredLocal(hasLocalReaction(sentence.id));
    setDownLocal(hasLocalDown(sentence.id));
  }, [sentence.id]);

  // opening a stone counts one view (once per visitor per sentence per day)
  useEffect(() => {
    if (!context.votable) return;
    let cancelled = false;
    void fetch("/api/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId: sentence.id }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && typeof data?.viewCount === "number") {
          setViews(data.viewCount);
          onVoted?.(sentence.id, { viewCount: data.viewCount });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // count once per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentence.id]);

  // rise from the stone's place on the wall: start transformed onto it, then let go
  useLayoutEffect(() => {
    const el = slabRef.current;
    if (!el) return;
    const to = el.getBoundingClientRect();
    // the same piece of stone, seen closer: this block's own face crop, scaled up
    const face = faceOf(block);
    const xs = block.points.map(([x]) => x);
    const ys = block.points.map(([, y]) => y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const width = Math.max(1, Math.max(...xs) - left);
    const height = Math.max(1, Math.max(...ys) - top);
    const points = block.points.map(([x, y]) =>
      `${(((x - left) / width) * 100).toFixed(2)}% ${(((y - top) / height) * 100).toFixed(2)}%`,
    );
    el.style.setProperty("--slab-outline", `polygon(${points.join(", ")})`);
    el.style.setProperty("--stone-face-image", `var(--stone-face-image-${face.kind})`);
    const setCrop = (size: number) => {
      const scale = size / Math.max(1, block.width);
      el.style.setProperty("--slab-texture-size", `${face.tile * scale}px`);
      el.style.setProperty("--slab-texture-position", `${-face.u * scale}px ${-face.v * scale}px`);
    };
    setCrop(to.width);
    const resize = new ResizeObserver(([entry]) => {
      if (entry) setCrop(entry.contentRect.width);
    });
    resize.observe(el);
    const sx = from.width / to.width;
    const sy = from.height / to.height;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    el.style.transition = "none";
    el.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
    el.style.opacity = "0.4";
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        el.style.transition = "";
        el.style.transform = "";
        el.style.opacity = "";
        setStage("open");
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      resize.disconnect();
    };
    // the face is fixed for the stone; re-run only for a new opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from]);

  const close = useCallback(() => {
    const el = slabRef.current;
    setStage("closing");
    // the buttons fade first, then the stone sinks back to its place
    window.setTimeout(() => {
      if (el) {
        const to = el.getBoundingClientRect();
        const sx = from.width / to.width;
        const sy = from.height / to.height;
        const dx = from.left + from.width / 2 - (to.left + to.width / 2);
        const dy = from.top + from.height / 2 - (to.top + to.height / 2);
        el.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
        el.style.opacity = "0";
      }
      window.setTimeout(onClose, 380);
    }, 180);
  }, [from, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.activeElement as HTMLElement | null;
    stoneRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [close]);

  // one vote per sentence: once kept or worn, both choices are closed
  const voted = firedLocal || downLocal;

  async function vote(kind: "fire" | "down") {
    if (pending || voted) return;
    setPending(kind);
    setError(null);
    try {
      const res = await fetch("/api/react", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: sentence.id,
          kind,
          ...(kind === "fire" ? { idempotencyKey: reactionIdempotencyKey(sentence.id) } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "DUPLICATE_REACTION") {
          if (kind === "fire") {
            rememberLocalReaction(sentence.id);
            setFiredLocal(true);
          } else {
            rememberLocalDown(sentence.id);
            setDownLocal(true);
          }
          return;
        }
        if (data.code === "ALREADY_VOTED") {
          setError("You already voted on this sentence. One vote each.");
          return;
        }
        setError(data.recovery ?? data.error ?? "That did not go through. Try again.");
        return;
      }
      if (kind === "fire") {
        rememberLocalReaction(sentence.id);
        setFiredLocal(true);
        setFire(data.reactionCount);
        onVoted?.(sentence.id, { reactionCount: data.reactionCount });
      } else {
        rememberLocalDown(sentence.id);
        setDownLocal(true);
        setDowns(data.downCount);
        onVoted?.(sentence.id, { downCount: data.downCount });
      }
    } catch {
      setError("Network failure. Try again.");
    } finally {
      setPending(null);
    }
  }

  const fame = block.fame;
  const famous = Boolean(fame?.crowned || fame?.tall);
  const style = sentence.style ?? "classic";

  return createPortal(
    <div className={`stone-modal is-${stage}`} role="dialog" aria-modal="true" aria-label="A stone from the wall">
      <button type="button" className="stone-modal-backdrop" aria-label="Close" onClick={close} tabIndex={-1} />
      <div ref={slabRef} className="stone-modal-slab">
        <div className="stone-modal-material" aria-hidden="true">
          <StoneEdgeFilter />
          <div className="stone-modal-material-face">
            {famous ? <StoneInscriptionLight /> : null}
          </div>
        </div>
        <div
          ref={stoneRef}
          className={`stone-modal-stone stone-block${famous ? " is-famous" : ""}`}
          tabIndex={-1}
        >
          <button type="button" className="stone-modal-close" onClick={close} aria-label="Close">
            ×
          </button>
          <div className="engraved-cell stone-modal-cell" data-style={style}>
            <p className="engraved-text stone-modal-text">{sentence.text}</p>
          </div>
          <p className="stone-modal-author">{sentence.author ? `— ${sentence.author}` : "Anonymous"}</p>

          <div className="stone-modal-fame">
            {context.votable ? (
              <>
                <span>
                  {formatPublicNumber(sentence.publicNumber)} · 🔥 {formatCount(fire)} · seen by {formatCount(views)}
                  {context.rank ? ` · ${ordinal(context.rank)} of ${formatCount(context.total)} on this Wall` : ""}
                </span>
                <FameMarks step={fame?.step ?? 0} />
              </>
            ) : (
              <span>{sentence.meta || "From history"}</span>
            )}
          </div>
          {linkLabel && sentence.href ? (
            <Link href={sentence.href} className="stone-modal-record">{linkLabel}</Link>
          ) : null}

          {sentence.historicalId ? (
            <HistoricalVotes key={sentence.historicalId} id={sentence.historicalId} active={stage === "open"} />
          ) : context.votable ? (
            <div className="stone-modal-actions" role="group" aria-label="Vote on this inscription" aria-hidden={stage !== "open"}>
              <StoneVoteButton
                kind="up"
                label={firedLocal ? "You kept it" : "Keep it"}
                onClick={() => void vote("fire")}
                disabled={voted || pending !== null || stage !== "open"}
                chosen={firedLocal}
                accessibleLabel={firedLocal ? `You kept this sentence. ${formatCount(fire)} fire` : voted ? "Keep it (you already voted)" : "Thumbs up: keep this sentence"}
              />
              <StoneVoteButton
                kind="down"
                label={downLocal ? "You wore it down" : "Wear it down"}
                onClick={() => void vote("down")}
                disabled={voted || pending !== null || stage !== "open"}
                chosen={downLocal}
                accessibleLabel={downLocal ? "You wore this sentence down" : voted ? "Wear it down (you already voted)" : "Thumbs down: let the weather wear it"}
              />
            </div>
          ) : null}
          {context.votable && downs > 0 ? (
            <p className="stone-modal-note">
              {formatCount(downs)} {downs === 1 ? "person has" : "people have"} worn this stone down. 👎 cracks the
              stone; only 🔥 decides what is kept forever.
            </p>
          ) : null}
          {error ? (
            <p className="stone-modal-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}
