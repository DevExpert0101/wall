import { protectAnonymousWrite } from "@/lib/abuse/protect";
import { clientIpHashForLimit } from "@/lib/abuse/ip";
import { mapPublishError } from "@/lib/data/rate-limit";
import { eventSlug, getEventOps, getEventSnapshot } from "@/lib/data/event";
import {
  addSimulatedDown,
  addSimulatedReaction,
  assertNotSimulatedInProduction,
  isSimulationEvent,
} from "@/lib/data/simulation";
import { isSimulation } from "@/lib/env";
import { assertReactOpen } from "@/lib/event/state";
import { isStrictBot } from "@/lib/ops/controls";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import {
  evaluateReactionIntegrity,
  observeReactionSuccess,
  persistReactionSignals,
  recordReactionSignals,
} from "@/lib/reactions/integrity";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { reactSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = reactSchema.parse(await readJson(request));
    const event = await getEventSnapshot(eventSlug());
    const ops = await getEventOps();
    assertNotSimulatedInProduction(event.id);
    assertReactOpen(event, ops);

    const user = await protectAnonymousWrite({
      request,
      action: "react",
      strictRateLimit: isStrictBot(ops),
    });
    const observed = {
      ipHash: clientIpHashForLimit(request),
      userId: user.id,
      messageId: body.messageId,
      newSession: !user.restored,
      userAgent: request.headers.get("user-agent"),
    };
    if (body.kind === "down") {
      const downCount =
        isSimulation() || isSimulationEvent(event.id)
          ? addSimulatedDown(body.messageId, user.id)
          : await addLiveDown(body.messageId, user.id);
      observeReactionSuccess(observed);
      return jsonOk({ downCount });
    }

    const signals = evaluateReactionIntegrity(observed);
    const reactionCount =
      isSimulation() || isSimulationEvent(event.id)
        ? addSimulatedReaction(body.messageId, user.id, body.idempotencyKey)
        : await addLiveReaction(body.messageId, user.id, body.idempotencyKey);

    observeReactionSuccess(observed);
    if (signals.length > 0) {
      recordReactionSignals(signals);
      void persistReactionSignals(signals);
    }

    return jsonOk({ reactionCount });
  } catch (error) {
    return jsonError(error);
  }
}

async function addLiveDown(messageId: string, userId: string): Promise<number> {
  const db = createServiceSupabase();
  const { data, error } = await db.rpc("add_down_reaction", { p_message_id: messageId, p_user_id: userId });
  if (error) throw mapPublishError(error.message);
  return data.down_count as number;
}

async function addLiveReaction(
  messageId: string,
  userId: string,
  idempotencyKey?: string,
): Promise<number> {
  const db = createServiceSupabase();
  const { data, error } = await db.rpc("add_fire_reaction", {
    p_message_id: messageId,
    p_user_id: userId,
    p_idempotency_key: idempotencyKey ?? null,
  });

  if (error) {
    throw mapPublishError(error.message);
  }

  return data.reaction_count as number;
}
