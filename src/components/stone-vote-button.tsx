import { Check, ThumbsDown, ThumbsUp } from "lucide-react";

export function StoneVoteButton({ kind, label, accessibleLabel, count, chosen, disabled, onClick }: {
  kind: "up" | "down";
  label: string;
  accessibleLabel: string;
  count?: string;
  chosen: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const Thumb = kind === "up" ? ThumbsUp : ThumbsDown;
  return (
    <button
      type="button"
      className="stone-vote"
      data-kind={kind}
      disabled={disabled}
      aria-pressed={chosen}
      aria-label={accessibleLabel}
      onClick={onClick}
    >
      <span className="stone-vote-mark" aria-hidden="true">
        <Thumb size={17} strokeWidth={1.7} />
        {chosen ? <Check className="stone-vote-check" size={12} strokeWidth={2.2} /> : null}
      </span>
      <span className="stone-vote-label">{label}</span>
      {count === undefined ? null : <span className="stone-vote-count" aria-hidden="true">{count}</span>}
    </button>
  );
}
