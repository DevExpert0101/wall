import { analyticsSchema } from "@/lib/validation";
import { sanitizeAnalyticsMetadata } from "@/lib/analytics";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { hasSupabaseConfig } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { clientIpHashForLimit } from "@/lib/abuse/ip";
import { ABUSE_LIMITS, rateLimitKey } from "@/lib/abuse/keys";
import { consumeRateLimit } from "@/lib/data/rate-limit";

export async function POST(request: Request) {
  try {
    // ISSUE-009: every accepted event is a service-role insert, so cap it per IP.
    const [limit, windowSeconds] = ABUSE_LIMITS.analytics.ip;
    await consumeRateLimit(
      rateLimitKey("analytics", "ip", clientIpHashForLimit(request)),
      limit,
      windowSeconds,
    );
    const body = analyticsSchema.parse(await readJson(request));
    const metadata = sanitizeAnalyticsMetadata(body.metadata);
    if (!hasSupabaseConfig()) {
      return jsonOk({ ok: true });
    }
    const db = createServiceSupabase();
    await db.from("analytics_events").insert({
      name: body.name,
      metadata,
    });
    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
