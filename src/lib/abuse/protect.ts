import { consumeRateLimit } from "@/lib/data/rate-limit";
import {
  ensureAnonymousUser,
  requireAnonymousUser,
  type AnonymousSession,
} from "@/lib/auth";
import { clientIpHashForLimit } from "@/lib/abuse/ip";
import {
  ABUSE_LIMITS,
  rateLimitKey,
  type AbuseAction,
} from "@/lib/abuse/keys";
import { isSimulation } from "@/lib/env";

type ProtectOptions = {
  request: Request;
  action: AbuseAction;
  strictRateLimit?: boolean;
};

export async function protectAnonymousWrite(options: ProtectOptions): Promise<AnonymousSession> {
  const { request, action, strictRateLimit } = options;

  if (isSimulation()) {
    return { id: "local-sim", restored: true };
  }

  const divisor = strictRateLimit ? 2 : 1;
  const ipHash = clientIpHashForLimit(request);
  const [limit, windowSeconds] = ABUSE_LIMITS[action].ip;
  await consumeRateLimit(rateLimitKey(action, "ip", ipHash), Math.ceil(limit / divisor), windowSeconds);

  const create = action !== "verify";
  const user = create
    ? await ensureAnonymousUser(request)
    : { ...(await requireAnonymousUser()), restored: true };

  const [userLimit, userWindow] = ABUSE_LIMITS[action].user;
  await consumeRateLimit(rateLimitKey(action, "user", user.id), Math.ceil(userLimit / divisor), userWindow);

  return user;
}
