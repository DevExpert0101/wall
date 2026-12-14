import {
  assertClaimNotLocked,
  rateLimitClaim,
  recordClaimAttempt,
  verifyMessageClaim,
} from "@/lib/ownership/claim";
import { consumeClaimChallenge, issueClaimSession } from "@/lib/ownership/claim-session";
import { clientIpHashForLimit } from "@/lib/abuse/ip";
import { eventSlug, getEventSnapshot } from "@/lib/data/event";
import { loadSealedEdition } from "@/lib/data/editions";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { claimSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ipHash = clientIpHashForLimit(request);
  let publicNumber = 0;
  let eventId: string | undefined;
  try {
    await rateLimitClaim(request);
    const body = claimSchema.parse(await readJson(request));
    publicNumber = body.publicNumber;
    await consumeClaimChallenge();
    // ISSUE-006: a past Wall stays claimable after the next one opens.
    const event = body.edition
      ? await loadSealedEdition(body.edition)
      : await getEventSnapshot(eventSlug());
    eventId = event.id;
    // ISSUE-031: #N on one Wall and #N on another are different sentences.
    await assertClaimNotLocked(request, body.publicNumber, event.id);
    const claim = await verifyMessageClaim({
      eventId: event.id,
      publicNumber: body.publicNumber,
      wallKey: body.wallKey,
      editionNumber: body.edition,
    });
    await recordClaimAttempt({
      publicNumber: body.publicNumber,
      outcome: "success",
      eventId: event.id,
      ipHash,
    });
    await issueClaimSession({
      messageId: claim.messageId,
      publicNumber: body.publicNumber,
      won: event.phase === "archived" && claim.won,
    });
    return jsonOk({
      verified: true,
      publicNumber: body.publicNumber,
      won: event.phase === "archived" && claim.won,
      nominated: claim.nominated,
    });
  } catch (error) {
    const outcome =
      error instanceof AppError && error.code === ERROR_CODES.CLAIM_LOCKED
        ? "locked"
        : error instanceof AppError && error.code === ERROR_CODES.RATE_LIMITED
          ? "rate_limited"
          : error instanceof AppError && error.code === ERROR_CODES.MESSAGE_NOT_FOUND
            ? "not_found"
            : "invalid";
    const skipAudit =
      error instanceof AppError &&
      (error.code === ERROR_CODES.CLAIM_CHALLENGE || error.code === ERROR_CODES.RATE_LIMITED);
    if (publicNumber > 0 && !skipAudit) {
      await recordClaimAttempt({ publicNumber, outcome, eventId, ipHash });
    }
    return jsonError(error);
  }
}
