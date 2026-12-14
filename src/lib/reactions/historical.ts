export type HistoricalVote = "up" | "down";

export type HistoricalVoteState = {
  upCount: number;
  downCount: number;
  vote: HistoricalVote | null;
};
