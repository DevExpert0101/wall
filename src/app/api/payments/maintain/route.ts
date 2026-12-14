import { jsonError, jsonOk } from "@/lib/http";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { hasSupabaseConfig, isSimulation } from "@/lib/env";
import { maintainDeposits } from "@/lib/payment/deposits";

export const maxDuration = 60;

/**
 * Deposit housekeeping (Vercel Cron): sweep paid deposits to the treasury,
 * retry failed sweeps and check newly expired addresses for late payments.
 * Protected by CRON_SECRET (Vercel sends it as a bearer token).
 */
export async function GET(request: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
      throw new AppError(ERROR_CODES.FORBIDDEN, "Not allowed.", 401);
    }
    if (isSimulation() || !hasSupabaseConfig()) return jsonOk({ skipped: true });
    return jsonOk(await maintainDeposits(25));
  } catch (error) {
    return jsonError(error);
  }
}
