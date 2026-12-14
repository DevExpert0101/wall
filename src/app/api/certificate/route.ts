import { ARCHIVAL_TAGLINE } from "@/lib/constants";
import { lookupCertificate } from "@/lib/certificate/lookup";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { certificateQuerySchema } from "@/lib/validation";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { hasSupabaseConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * ISSUE-014: the Wall Key travels only in a POST body, never in a URL, where it
 * would land in history, logs and Referer headers.
 */
export async function POST(request: Request) {
  try {
    const { token } = certificateQuerySchema.parse(await readJson(request));
    const data = await lookupCertificate(token);
    if (hasSupabaseConfig()) {
      const db = createServiceSupabase();
      await db.from("analytics_events").insert({
        name: "certificate_viewed",
        metadata: { publicNumber: data.publicNumber },
      });
    }
    return jsonOk(
      { ...data, tagline: data.tagline || ARCHIVAL_TAGLINE },
      { cache: "private, no-store" },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function GET() {
  return jsonError(
    new AppError(
      ERROR_CODES.VALIDATION,
      "Send the Wall Key in a POST body. It is never accepted in a URL.",
      405,
    ),
  );
}
