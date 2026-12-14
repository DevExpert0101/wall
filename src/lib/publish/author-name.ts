import { AppError, ERROR_CODES } from "@/lib/errors";
import { graphemeCount, normalizeMessage } from "@/lib/message/normalize";
import { evaluateModeration } from "@/lib/moderation/rules";

import { AUTHOR_NAME_MAX } from "@/lib/constants";

export { AUTHOR_NAME_MAX };

const LINKISH = /(https?:\/\/|www\.|\.[a-z]{2,}(\/|\b))/i;
const EMAILISH = /\S+@\S+\.\S+/;
const HANDLE = /(^|\s)@\w/;
const PHONEISH = /(\d[\s().-]*){6,}/;

/** Trimmed, single-spaced, NFC; empty becomes null (anonymous). */
export function normalizeAuthorName(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const name = normalizeMessage(raw).replace(/\s+/g, " ").trim();
  return name.length > 0 ? name : null;
}

/**
 * Check a signature before checkout. A name is shown in public forever, so it
 * passes the same moderation as the sentence, and it may not carry a link, an
 * email, a handle or a phone number: it is a name, not an advertisement or a
 * way to reach someone.
 */
export function validateAuthorName(raw: string | null | undefined): string | null {
  const name = normalizeAuthorName(raw);
  if (name === null) return null;
  if (graphemeCount(name) > AUTHOR_NAME_MAX) {
    throw new AppError(ERROR_CODES.VALIDATION, `Your name must be ${AUTHOR_NAME_MAX} characters or fewer.`);
  }
  if (LINKISH.test(name) || EMAILISH.test(name) || HANDLE.test(name) || PHONEISH.test(name)) {
    throw new AppError(
      ERROR_CODES.VALIDATION,
      "Sign with a name only: no links, emails, handles or phone numbers.",
    );
  }
  const review = evaluateModeration(name);
  if (review.decision !== "allowed") {
    throw new AppError(ERROR_CODES.MODERATION_REJECTED, "That name can't go on the Wall. Try another, or leave it blank.");
  }
  return name;
}
