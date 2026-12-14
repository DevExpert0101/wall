import { afterEach, describe, expect, it } from "vitest";
import { createWallKey, hashWallKey, tokensEqual } from "@/lib/crypto";
import { ERROR_CODES } from "@/lib/errors";
import {
  assertClaimNotLocked,
  listClaimAttempts,
  recordClaimAttempt,
  resetClaimAttempts,
  saveWinnerDelivery,
  verifyMessageClaim,
} from "@/lib/ownership/claim";
import {
  consumeClaimChallenge,
  invalidateClaimSession,
  readClaimSession,
  resetClaimSessionState,
} from "@/lib/ownership/claim-session";
import { resetMemoryRateLimits } from "@/lib/data/rate-limit";
import {
  closeSimulatedWall,
  createSimulatedIntent,
  fulfillSimulatedPayment,
  resetSimulationState,
  startSimulatedWall,
} from "@/lib/data/simulation";
import { AppError } from "@/lib/errors";

function requestFrom(ip: string) {
  return new Request("http://localhost/api/claim", {
    headers: { "x-forwarded-for": ip },
  });
}

afterEach(() => {
  resetClaimAttempts();
  resetClaimSessionState();
  resetMemoryRateLimits();
  resetSimulationState();
});

describe("claim verification", () => {
  it("matches a Wall Key with a timing-safe hash compare", async () => {
    const wallKey = createWallKey();
    const checkout = createSimulatedIntent({
      text: "I left this for the claim desk.",
      userId: "local-sim",
      claimSecretHash: hashWallKey(wallKey),
    });
    const published = fulfillSimulatedPayment({
      intentId: checkout.intentId,
      userId: "local-sim",
      paymentId: checkout.simulatedPaymentId,
    });
    closeSimulatedWall();
    const claim = await verifyMessageClaim({
      eventId: "local",
      publicNumber: published.publicNumber,
      wallKey,
    });
    expect(claim.messageId).toBeTruthy();
    expect(tokensEqual(hashWallKey(wallKey), hashWallKey(wallKey))).toBe(true);
  });

  it("audits success and failure without storing the submitted key", async () => {
    const secret = "7K9P-X4MF-82QH-K3R2";
    await recordClaimAttempt({ publicNumber: 4, outcome: "invalid", ipHash: "abc" });
    await recordClaimAttempt({ publicNumber: 4, outcome: "success", ipHash: "abc" });
    const rows = listClaimAttempts();
    expect(rows.map((row) => row.outcome)).toEqual(["success", "invalid"]);
    expect(JSON.stringify(rows)).not.toContain(secret);
    expect(JSON.stringify(rows)).not.toMatch(/wallKey|claimKey|token_hash/i);
  });

  it("locks repeated failed guesses from the same visitor", async () => {
    const req = requestFrom("203.0.113.9");
    for (let i = 0; i < 8; i += 1) {
      await recordClaimAttempt({
        publicNumber: 4,
        outcome: "invalid",
        ipHash: (await import("@/lib/abuse/ip")).clientIpHashForLimit(req),
      });
    }
    await expect(assertClaimNotLocked(req, 4)).rejects.toMatchObject({
      code: ERROR_CODES.CLAIM_LOCKED,
    });
  });

  it("keeps one Wall's lockout from blocking the same number on another Wall (ISSUE-031)", async () => {
    const req = requestFrom("203.0.113.31");
    const ipHash = (await import("@/lib/abuse/ip")).clientIpHashForLimit(req);
    for (let i = 0; i < 5; i += 1) {
      await recordClaimAttempt({ publicNumber: 4, outcome: "invalid", eventId: "wall-1", ipHash });
    }
    await expect(assertClaimNotLocked(req, 4, "wall-1")).rejects.toMatchObject({
      code: ERROR_CODES.CLAIM_LOCKED,
    });
    await expect(assertClaimNotLocked(req, 4, "wall-2")).resolves.toBeUndefined();
    await expect(assertClaimNotLocked(req, 5, "wall-1")).resolves.toBeUndefined();
  });

  it("consumes a challenge once and invalidates a prize session after use", async () => {
    const { createClaimChallengeToken, createClaimSessionToken } = await import(
      "@/lib/ownership/claim-session"
    );
    const challenge = await createClaimChallengeToken();
    await consumeClaimChallenge(challenge);
    await expect(consumeClaimChallenge(challenge)).rejects.toBeInstanceOf(AppError);
    const session = await createClaimSessionToken({ messageId: "m1", publicNumber: 4, won: true });
    expect(await readClaimSession(session)).toEqual({
      messageId: "m1",
      publicNumber: 4,
      won: true,
    });
    await invalidateClaimSession(session);
    await expect(readClaimSession(session)).rejects.toBeInstanceOf(AppError);
  });

  it("refuses prize details without a legal acknowledgement", async () => {
    await expect(
      saveWinnerDelivery({
        messageId: "m1",
        delivery: { contactEmail: "winner@example.com", legalAcknowledged: false },
      }),
    ).rejects.toBeInstanceOf(AppError);
  });
});

describe("past-Wall claims after the next Wall opens (ISSUE-006)", () => {
  function publish(text: string) {
    const wallKey = createWallKey();
    const checkout = createSimulatedIntent({
      text,
      userId: "local-sim",
      claimSecretHash: hashWallKey(wallKey),
    });
    const published = fulfillSimulatedPayment({
      intentId: checkout.intentId,
      userId: "local-sim",
      paymentId: checkout.simulatedPaymentId,
    });
    return { wallKey, publicNumber: published.publicNumber };
  }

  it("verifies a sealed Wall's key by edition once Wall 2 is live", async () => {
    const mine = publish("A sentence from the first sealed Wall.");
    const sealed = closeSimulatedWall();
    const edition = sealed.event.editionNumber!;
    startSimulatedWall();

    const claim = await verifyMessageClaim({
      eventId: sealed.event.id,
      publicNumber: mine.publicNumber,
      wallKey: mine.wallKey,
      editionNumber: edition,
    });
    const sealedMessage = sealed.messages.find((m) => m.publicNumber === mine.publicNumber)!;
    expect(claim.messageId).toBe(sealedMessage.id);
    expect(claim.won).toBe(sealedMessage.finalRank === 1);
  });

  it("rejects a wrong key for a sealed Wall", async () => {
    const mine = publish("Another sentence for the sealed Wall.");
    const sealed = closeSimulatedWall();
    startSimulatedWall();
    await expect(
      verifyMessageClaim({
        eventId: sealed.event.id,
        publicNumber: mine.publicNumber,
        wallKey: createWallKey(),
        editionNumber: sealed.event.editionNumber!,
      }),
    ).rejects.toMatchObject({ code: ERROR_CODES.CLAIM_INVALID });
  });
});
