import { z } from "zod";
import { clientIpHashForLimit } from "@/lib/abuse/ip";
import { ABUSE_LIMITS, rateLimitKey } from "@/lib/abuse/keys";
import { sha256Hex } from "@/lib/crypto";
import { mapPublishError, consumeRateLimit } from "@/lib/data/rate-limit";
import { addSimulatedView, isSimulationEvent } from "@/lib/data/simulation";
import { eventSlug, getEventSnapshot } from "@/lib/data/event";
import { isSimulation } from "@/lib/env";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { createServiceSupabase } from "@/lib/supabase/admin";

const viewSchema = z.object({ messageId: z.string().uuid() });

/**
 * Someone opened a sentence. Counted once per visitor per sentence per day,
 * keyed by a salted hash of their address (never stored raw, never a session:
 * reading must not create an account). Rate limited per address.
 */
export async function POST(request: Request) {
  try {
    const ipHash = clientIpHashForLimit(request);
    const [limit, windowSeconds] = ABUSE_LIMITS.view.ip;
    await consumeRateLimit(rateLimitKey("view", "ip", ipHash), limit, windowSeconds);
    const body = viewSchema.parse(await readJson(request));
    const viewer = sha256Hex(`view:${ipHash}`).slice(0, 32);
    const event = await getEventSnapshot(eventSlug());
    if (isSimulation() || isSimulationEvent(event.id)) {
      return jsonOk({ viewCount: addSimulatedView(body.messageId, viewer) });
    }
    const db = createServiceSupabase();
    const { data, error } = await db.rpc("add_message_view", { p_message_id: body.messageId, p_viewer: viewer });
    if (error) throw mapPublishError(error.message);
    return jsonOk({ viewCount: data.view_count as number });
  } catch (error) {
    return jsonError(error);
  }
}
