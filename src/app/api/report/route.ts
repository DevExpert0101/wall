import { protectAnonymousWrite } from "@/lib/abuse/protect";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { addSimulatedReport } from "@/lib/data/simulation";
import { hasSupabaseConfig, isSimulation } from "@/lib/env";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { reportSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = reportSchema.parse(await readJson(request));
    const user = await protectAnonymousWrite({ request, action: "report" });
    // ISSUE-010: local mode has no reports table.
    if (isSimulation() || !hasSupabaseConfig()) {
      addSimulatedReport({ messageId: body.messageId, category: body.category, detail: body.detail });
      return jsonOk({ ok: true });
    }
    const db = createServiceSupabase();
    const { error } = await db.from("reports").insert({
      message_id: body.messageId,
      reporter_user_id: user.id,
      category: body.category,
      detail: body.detail ?? null,
      status: "open",
    });
    if (error) {
      // 23503: the message id does not exist.
      if (error.code === "23503") {
        throw new AppError(ERROR_CODES.MESSAGE_NOT_FOUND, "Message not found.", 404);
      }
      throw new AppError(ERROR_CODES.UNAVAILABLE, "The report could not be saved.", 503);
    }
    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
