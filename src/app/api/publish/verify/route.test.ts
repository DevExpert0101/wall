import { beforeEach, describe, expect, it, vi } from "vitest";

/** ISSUE-011: an intent that expires mid-verify must end up stored as expired. */

const updates: Array<{ table: string; patch: Record<string, unknown>; filters: Record<string, unknown> }> = [];
let rpcError: { message: string } | null = null;
let intentEventId: string;
const CURRENT_EVENT_ID = "22222222-2222-4222-8222-222222222222";
const EARLIER_EVENT_ID = "33333333-3333-4333-8333-333333333333";

function from(table: string) {
  const filters: Record<string, unknown> = {};
  let patch: Record<string, unknown> | null = null;
  const builder = {
    select: () => builder,
    insert: () => builder,
    update: (next: Record<string, unknown>) => {
      patch = next;
      return builder;
    },
    eq: (col: string, value: unknown) => {
      filters[col] = value;
      return builder;
    },
    maybeSingle: async () => ({
      data:
        table === "payment_intents"
          ? {
              id: INTENT_ID,
              event_id: intentEventId,
              anonymous_user_id: "user-1",
              status: "created",
              expires_at: new Date(Date.now() + 60_000).toISOString(),
              message_text: "A sentence that was paid for.",
              message_hash: "h",
              amount: "1",
              currency: "USD",
              network: "bsc",
              recipient_wallet: "0x0000000000000000000000000000000000000001",
              claim_secret_hash: "k".repeat(64),
            }
          : table === "events" && filters.id === EARLIER_EVENT_ID
            ? {
                starts_at: "2020-01-01T00:00:00Z",
                ends_at: "2020-01-02T00:00:00Z",
                archived_at: "2020-01-02T00:00:00Z",
                finalized_at: "2020-01-02T00:00:00Z",
              }
            : null,
      error: null,
    }),
    then: (resolve: (value: { data: null; error: null }) => unknown) => {
      if (patch) updates.push({ table, patch, filters: { ...filters } });
      return Promise.resolve({ data: null, error: null }).then(resolve);
    },
  };
  return builder;
}

const INTENT_ID = "11111111-1111-4111-8111-111111111111";

vi.mock("@/lib/supabase/admin", () => ({
  createServiceSupabase: () => ({
    from,
    rpc: async () => ({ data: null, error: rpcError }),
  }),
}));
vi.mock("@/lib/abuse/protect", () => ({
  protectAnonymousWrite: async () => ({ id: "user-1", restored: true }),
}));
vi.mock("@/lib/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/env")>()),
  isSimulation: () => false,
}));
vi.mock("@/lib/data/event", () => ({
  eventSlug: () => "wall-1",
  getEventSnapshot: async () => ({
    id: CURRENT_EVENT_ID,
    phase: "live",
    endsAt: new Date(Date.now() + 3_600_000).toISOString(),
  }),
}));
vi.mock("@/lib/data/simulation", () => ({
  assertNotSimulatedInProduction: () => {},
  fulfillSimulatedPayment: vi.fn(),
  isSimulationEvent: () => false,
}));
vi.mock("@/lib/payment/fulfillment", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/payment/fulfillment")>()),
  assertIntentOwned: () => {},
  assertIntentFulfillable: () => {},
}));
vi.mock("@/lib/payment/provider", () => ({
  getPaymentProvider: () => ({
    network: "bsc",
    verify: async () => ({
      id: "0x" + "a".repeat(64),
      sender: "0x0000000000000000000000000000000000000002",
      recipient: "0x0000000000000000000000000000000000000001",
      amount: "1",
      network: "bsc",
      token: "USDT",
    }),
  }),
}));
vi.mock("@/lib/payment/deposits", () => ({
  markDepositPaid: vi.fn(async () => {}),
  sweepDeposit: vi.fn(async () => {}),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: () => {},
}));
vi.mock("@/lib/publish/preflight", () => ({
  preflightMessage: async (text: string) => ({ text, moderationStatus: "approved" }),
}));

const { POST } = await import("./route");

function verify() {
  return POST(
    new Request("http://x/api/publish/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intentId: INTENT_ID, transactionHash: "0x" + "a".repeat(64) }),
    }),
  );
}

describe("POST /api/publish/verify (ISSUE-011)", () => {
  beforeEach(() => {
    updates.length = 0;
    rpcError = null;
    intentEventId = CURRENT_EVENT_ID;
  });

  it("stores the intent as expired when the RPC rejects it as expired", async () => {
    rpcError = { message: "intent_expired" };
    const res = await verify();
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(updates).toContainEqual({
      table: "payment_intents",
      patch: { status: "expired" },
      filters: { id: INTENT_ID, status: "created" },
    });
  });

  it("does not touch the intent status for other publish errors", async () => {
    rpcError = { message: "wrong_recipient" };
    await verify();
    expect(updates.filter((u) => u.table === "payment_intents")).toEqual([]);
  });

  it("reports a payment for a closed Wall when a different edition is live", async () => {
    intentEventId = EARLIER_EVENT_ID;
    const res = await verify();
    expect(await res.json()).toMatchObject({ code: "PAID_AFTER_CLOSE" });
  });
});
