import { z } from "zod";
import { protectAnonymousWrite } from "@/lib/abuse/protect";
import { peekAnonymousUser } from "@/lib/auth";
import { FAMOUS_SENTENCES } from "@/lib/content/famous-sentences";
import { isSimulation } from "@/lib/env";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import type { HistoricalVote, HistoricalVoteState } from "@/lib/reactions/historical";
import { createServiceSupabase } from "@/lib/supabase/admin";

const sentenceId = z.string().min(1).max(128);
const voteInput = z.object({ id: sentenceId, kind: z.enum(["up", "down"]) });
const simulationVotes = new Map<string, HistoricalVote>();

function missingSentence() {
  return new AppError(ERROR_CODES.MESSAGE_NOT_FOUND, "This historical inscription could not be found.", 404);
}

async function voteState(id: string, userId: string | null, kind?: HistoricalVote): Promise<HistoricalVoteState> {
  if (isSimulation()) {
    if (!FAMOUS_SENTENCES.some((sentence) => sentence.id === id)) throw missingSentence();
    if (kind && !simulationVotes.has(id)) simulationVotes.set(id, kind);
    const vote = simulationVotes.get(id) ?? null;
    return { upCount: vote === "up" ? 1 : 0, downCount: vote === "down" ? 1 : 0, vote };
  }

  const db = createServiceSupabase();
  const args = { p_sentence_id: id, p_user_id: userId };
  const { data, error } = kind
    ? await db.rpc("cast_famous_vote", { ...args, p_kind: kind })
    : await db.rpc("famous_vote_state", args);

  if (error) throw new AppError(ERROR_CODES.UNAVAILABLE, "Historical voting is temporarily unavailable.", 503);
  if (!data) throw missingSentence();
  return data as HistoricalVoteState;
}

export async function GET(request: Request) {
  try {
    const id = sentenceId.parse(new URL(request.url).searchParams.get("id"));
    const user = isSimulation() ? null : await peekAnonymousUser();
    return jsonOk(await voteState(id, user?.id ?? null));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { id, kind } = voteInput.parse(await readJson(request));
    const user = await protectAnonymousWrite({ request, action: "react" });
    return jsonOk(await voteState(id, user.id, kind));
  } catch (error) {
    return jsonError(error);
  }
}
