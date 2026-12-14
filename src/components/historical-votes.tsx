"use client";

import { useEffect, useState } from "react";
import { StoneVoteButton } from "@/components/stone-vote-button";
import type { HistoricalVote, HistoricalVoteState } from "@/lib/reactions/historical";
import { formatCount } from "@/lib/utils";

const options = [
  { kind: "up", label: "Thumbs up", spoken: "upvotes" },
  { kind: "down", label: "Thumbs down", spoken: "downvotes" },
] as const;

export function HistoricalVotes({ id, active }: { id: string; active: boolean }) {
  const [stats, setStats] = useState<HistoricalVoteState | null>(null);
  const [checking, setChecking] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/famous-vote?id=${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(async (response) => {
        if (response.ok) setStats(await response.json() as HistoricalVoteState);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, [id]);

  async function vote(kind: HistoricalVote) {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/famous-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, kind }),
      });
      const result = await response.json();
      if (response.ok) setStats(result as HistoricalVoteState);
      else setError(result.recovery ?? "Your vote could not be saved. Try again.");
    } catch {
      setError("Your vote could not be saved. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="stone-modal-actions" role="group" aria-label="Vote on this historical inscription" aria-hidden={!active}>
        {options.map(({ kind, label, spoken }) => {
          const chosen = stats?.vote === kind;
          const count = kind === "up" ? stats?.upCount : stats?.downCount;
          return (
            <StoneVoteButton
              key={kind}
              kind={kind}
              label={label}
              accessibleLabel={count === undefined ? label : `${label}, ${formatCount(count)} ${spoken}`}
              count={count === undefined ? "—" : formatCount(count)}
              chosen={chosen}
              disabled={!active || checking || pending || Boolean(stats?.vote)}
              onClick={() => void vote(kind)}
            />
          );
        })}
      </div>
      {stats?.vote ? <p className="stone-modal-note" role="status">Your vote is recorded.</p> : null}
      {error ? <p className="stone-modal-error" role="alert">{error}</p> : null}
    </>
  );
}
