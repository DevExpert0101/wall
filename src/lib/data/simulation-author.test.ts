import { afterEach, describe, expect, it } from "vitest";
import { createWallKey, hashWallKey } from "@/lib/crypto";
import {
  createSimulatedIntent,
  fulfillSimulatedPayment,
  resetSimulationState,
  simulatedMessageList,
} from "@/lib/data/simulation";

afterEach(() => resetSimulationState());

function publish(text: string, authorName?: string | null) {
  const checkout = createSimulatedIntent({
    text,
    userId: "local-sim",
    claimSecretHash: hashWallKey(createWallKey()),
    authorName,
  });
  return fulfillSimulatedPayment({
    intentId: checkout.intentId,
    userId: "local-sim",
    paymentId: checkout.simulatedPaymentId,
  });
}

describe("signed sentences in local simulation", () => {
  it("carries the checkout's signature onto the published sentence", () => {
    const signed = publish("Signed in the practice wall.", "Ada Lovelace");
    const anonymous = publish("Left without a name.");
    const list = simulatedMessageList();
    expect(list.find((m) => m.publicNumber === signed.publicNumber)?.authorName).toBe("Ada Lovelace");
    expect(list.find((m) => m.publicNumber === anonymous.publicNumber)?.authorName ?? null).toBeNull();
  });
});
