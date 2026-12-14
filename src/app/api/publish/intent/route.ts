import { CHAIN_IDS, PAYMENT_CURRENCY, PAYMENT_INTENT_TTL_SECONDS, PRICE_USDC } from "@/lib/constants";
import { createWallKey, hashWallKey } from "@/lib/crypto";
import { protectAnonymousWrite } from "@/lib/abuse/protect";
import { eventSlug, getEventOps, getEventSnapshot } from "@/lib/data/event";
import { assertNotSimulatedInProduction, createSimulatedIntent, isSimulationEvent } from "@/lib/data/simulation";
import { after } from "next/server";
import { getNetwork, isSimulation } from "@/lib/env";
import { maintainDeposits, newDepositKey, saveDepositAddress } from "@/lib/payment/deposits";
import { assertProductionEnv } from "@/lib/env/production";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { assertPublishOpen } from "@/lib/event/state";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { bindMessageHash } from "@/lib/payment/fulfillment";
import { validateAuthorName } from "@/lib/publish/author-name";
import { preflightMessage } from "@/lib/publish/preflight";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { composeSchema } from "@/lib/validation";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    // ISSUE-022: never sell a sentence from a misconfigured production deployment.
    assertProductionEnv();
    const body = composeSchema.parse(await readJson(request));
    const user = await protectAnonymousWrite({
      request,
      action: "intent",
    });

    const { text, moderationStatus, decision } = await preflightMessage(body.message);
    const authorName = validateAuthorName(body.authorName);

    const event = await getEventSnapshot(eventSlug());
    const ops = await getEventOps();
    assertNotSimulatedInProduction(event.id);
    assertPublishOpen(event, ops);

    const wallKey = createWallKey();
    const claimSecretHash = hashWallKey(wallKey);

    if (isSimulation() || isSimulationEvent(event.id)) {
      const checkout = createSimulatedIntent({
        text,
        userId: user.id,
        claimSecretHash,
        authorName,
      });
      return jsonOk({
        intentId: checkout.intentId,
        wallKey,
        amount: checkout.amount,
        currency: checkout.currency,
        network: checkout.network,
        recipient: checkout.recipient,
        expiresAt: checkout.expiresAt,
        messageHash: checkout.messageHash,
        messagePreview: text,
        decision,
        moderationStatus,
        chainId: CHAIN_IDS[checkout.network as keyof typeof CHAIN_IDS],
        simulated: true,
        simulatedPaymentId: checkout.simulatedPaymentId,
      });
    }

    const ttl =
      Number(process.env.PAYMENT_INTENT_TTL_SECONDS) || PAYMENT_INTENT_TTL_SECONDS;
    const expiresAt = new Date(Math.min(Date.now() + ttl * 1000, Date.parse(event.endsAt))).toISOString();
    // a fresh address for this checkout only; the treasury itself stays secret
    const deposit = newDepositKey();
    const recipient = deposit.address;
    const network = getNetwork();
    const messageHash = bindMessageHash(text);

    const db = createServiceSupabase();
    const { data, error } = await db
      .from("payment_intents")
      .insert({
        event_id: event.id,
        anonymous_user_id: user.id,
        message_text: text,
        message_hash: messageHash,
        claim_secret_hash: claimSecretHash,
        author_name: authorName,
        amount: PRICE_USDC,
        currency: PAYMENT_CURRENCY,
        network,
        recipient_wallet: recipient,
        status: "created",
        expires_at: expiresAt,
      })
      .select("id, expires_at")
      .single();

    if (error || !data) {
      throw new AppError(ERROR_CODES.UNAVAILABLE, "Could not create payment intent.", 503);
    }
    await saveDepositAddress({
      intentId: data.id as string,
      network,
      expiresAt: data.expires_at as string,
      address: deposit.address,
      sealed: deposit.sealed,
    });
    // Housekeeping sweeps paid deposits and parks expired addresses for recovery.
    after(() => maintainDeposits(5).then(() => undefined, () => undefined));

    return jsonOk({
      intentId: data.id,
      wallKey,
      amount: PRICE_USDC,
      currency: PAYMENT_CURRENCY,
      network,
      recipient,
      expiresAt: data.expires_at,
      messageHash,
      messagePreview: text,
      decision,
      moderationStatus,
      chainId: CHAIN_IDS[network],
    });
  } catch (error) {
    return jsonError(error);
  }
}
