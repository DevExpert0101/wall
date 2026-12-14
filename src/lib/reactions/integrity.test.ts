import { afterEach, describe, expect, it } from "vitest";
import { publicIpLeak } from "@/lib/abuse/redact";
import {
  REACTION_VELOCITY,
  evaluateReactionIntegrity,
  listReactionSignals,
  observeReactionSuccess,
  publicReactionSubject,
  recordReactionSignals,
  resetReactionIntegrity,
} from "@/lib/reactions/integrity";

const MESSAGE = "00000000-0000-4000-8000-000000000004";
const BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function observe(input: {
  ipHash?: string;
  userId?: string;
  messageId?: string;
  newSession?: boolean;
  userAgent?: string;
  at?: number;
}) {
  observeReactionSuccess({
    ipHash: input.ipHash ?? "abc123def4567890",
    userId: input.userId ?? "user-1",
    messageId: input.messageId ?? MESSAGE,
    newSession: input.newSession ?? false,
    userAgent: input.userAgent ?? BROWSER,
    at: input.at,
  });
}

function decide(input: {
  ipHash?: string;
  userId?: string;
  messageId?: string;
  newSession?: boolean;
  userAgent?: string | null;
} = {}) {
  return evaluateReactionIntegrity({
    ipHash: input.ipHash ?? "abc123def4567890",
    userId: input.userId ?? "user-1",
    messageId: input.messageId ?? MESSAGE,
    newSession: input.newSession ?? false,
    userAgent: input.userAgent === undefined ? BROWSER : input.userAgent,
  });
}

afterEach(() => {
  resetReactionIntegrity();
});

describe("reaction integrity", () => {
  it("records no signals for a normal first reaction", () => {
    expect(decide()).toEqual([]);
  });

  it("detects an IP burst after the threshold", () => {
    for (let i = 0; i < REACTION_VELOCITY.ipBurst.count; i += 1) {
      observe({ userId: `burst-${i}` });
    }
    expect(decide({ userId: "burst-last" })).toContainEqual(
      expect.objectContaining({ kind: "ip_burst", count: REACTION_VELOCITY.ipBurst.count }),
    );
  });

  it("escalates session farming after eight new sessions from one address", () => {
    for (let i = 0; i < REACTION_VELOCITY.sessionFarm.newUsers; i += 1) {
      observe({ userId: `farm-${i}`, newSession: true });
    }
    const ninth = decide({ userId: "farm-8", newSession: true });
    expect(ninth).toContainEqual(expect.objectContaining({ kind: "session_farm" }));
  });

  it("records scripted clients for operators", () => {
    expect(decide({ userAgent: "curl/8.7.1" })).toContainEqual(
      expect.objectContaining({ kind: "scripted_client" }),
    );
  });

  it("exposes hashed subjects only — no raw IPs or Wall Keys", () => {
    for (let i = 0; i < REACTION_VELOCITY.ipBurst.count; i += 1) {
      observe({ userId: `vis-${i}` });
    }
    recordReactionSignals(decide({ userId: "vis-last", userAgent: "python-requests/2.32.0" }));
    const rows = listReactionSignals();
    expect(rows.length).toBeGreaterThan(0);
    expect(publicIpLeak(rows)).toBe(false);
    expect(JSON.stringify(rows)).not.toMatch(/192\.168\.|10\.\d+\.|wall[_-]?key|wk_/i);
    expect(publicReactionSubject("addr", "abc123def4567890")).toBe("addr:abc123def456");
  });
});
