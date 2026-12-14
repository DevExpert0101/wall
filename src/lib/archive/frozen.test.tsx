import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { GET as download } from "@/app/archive/[edition]/download/route";
import { ArchiveVerifyView } from "@/components/archive-verify";
import { buildCanonicalArchive, serializeCanonicalArchive } from "@/lib/archive/canonical";
import {
  freezeArchive,
  readFrozenArchive,
  redactAfterSeal,
  removedAfterSeal,
} from "@/lib/archive/frozen";
import { sha256Hex, createWallKey, hashWallKey } from "@/lib/crypto";
import { loadPublicArchive } from "@/lib/data/editions";
import {
  closeSimulatedWall,
  createSimulatedIntent,
  fulfillSimulatedPayment,
  moderateSimulatedMessage,
  resetSimulationState,
} from "@/lib/data/simulation";
import type { EventSnapshot, PublicMessage } from "@/lib/types";

/** ISSUE-012: a removal after the seal must not break the seal. */

function message(publicNumber: number, text: string, isRemoved = false): PublicMessage {
  return {
    id: `m-${publicNumber}`,
    publicNumber,
    text,
    isRemoved,
    reactionCount: publicNumber,
    finalRank: publicNumber,
    publishedAt: `2026-12-01T00:0${publicNumber}:00.000Z`,
  } as PublicMessage;
}

const event = {
  id: "event-1",
  slug: "the-wall",
  title: "THE WALL",
  editionNumber: 1,
  startsAt: "2026-12-01T00:00:00.000Z",
  endsAt: "2026-12-02T00:00:00.000Z",
  finalizedAt: "2026-12-02T00:05:00.000Z",
  totalMessages: 2,
  totalReactions: 3,
} as EventSnapshot;

describe("frozen archive helpers", () => {
  const sealed = buildCanonicalArchive({ event, messages: [message(1, "first"), message(2, "second")] });

  it("freezes the exact fingerprinted bytes and reads them back", () => {
    const frozen = freezeArchive(sealed);
    expect(frozen.archiveHash).toBe(sealed.archiveHash);
    expect(sha256Hex(frozen.text)).toBe(sealed.archiveHash);
    const read = readFrozenArchive(frozen);
    expect(read.archiveHash).toBe(sealed.archiveHash);
    expect(read.merkleRoot).toBe(sealed.merkleRoot);
    expect(read.messages.map((m) => m.text)).toEqual(["first", "second"]);
  });

  it("refuses stored bytes that no longer match their fingerprint", () => {
    const frozen = freezeArchive(sealed);
    expect(() => readFrozenArchive({ ...frozen, text: frozen.text.replace("second", "forged") })).toThrow(
      /does not match/,
    );
  });

  it("finds sentences removed after the seal, not ones removed before it", () => {
    const withEarlyRemoval = buildCanonicalArchive({
      event,
      messages: [message(1, "first"), message(2, "[removed]", true)],
    });
    const now = [message(1, "[removed]", true), message(2, "[removed]", true)];
    expect(removedAfterSeal(withEarlyRemoval, now)).toEqual([1]);
    expect(removedAfterSeal(sealed, [message(1, "first"), message(2, "second")])).toEqual([]);
  });

  it("withholds removed text in the public copy and says so", () => {
    const redacted = redactAfterSeal(sealed, [2]);
    expect(redacted.redactedAfterSeal).toEqual([2]);
    expect(redacted.messages[1]).toMatchObject({ publicNumber: 2, text: "", isRemoved: true });
    expect(redacted.messages[0]!.text).toBe("first");
    expect(serializeCanonicalArchive(redacted)).not.toContain("second");
  });
});

describe("a removal after the seal (simulation)", () => {
  afterEach(() => {
    resetSimulationState();
  });

  function publish(text: string) {
    const checkout = createSimulatedIntent({
      text,
      userId: "local-sim",
      claimSecretHash: hashWallKey(createWallKey()),
    });
    return fulfillSimulatedPayment({
      intentId: checkout.intentId,
      userId: "local-sim",
      paymentId: checkout.simulatedPaymentId,
    });
  }

  it("keeps the seal verified and withholds the removed text from the download", async () => {
    const SECRET = "A sentence that stewardship removes after the seal.";
    const published = publish(SECRET);
    const sealedWall = closeSimulatedWall();
    const edition = sealedWall.event.editionNumber!;
    const fingerprint = sealedWall.event.archiveHash!;

    const before = await loadPublicArchive(sealedWall.event);
    expect(before.sealed.archiveHash).toBe(fingerprint);
    expect(before.redactedAfterSeal).toEqual([]);
    const clean = await download(new Request("http://localhost/archive/1/download"), {
      params: Promise.resolve({ edition: String(edition) }),
    });
    const cleanText = await clean.text();
    expect(sha256Hex(cleanText)).toBe(fingerprint);
    expect(cleanText).toContain(SECRET);

    const sealedMessage = sealedWall.messages.find((m) => m.publicNumber === published.publicNumber)!;
    moderateSimulatedMessage({ messageId: sealedMessage.id, action: "remove" });

    const after = await loadPublicArchive(sealedWall.event);
    expect(after.sealed.archiveHash).toBe(fingerprint);
    expect(after.redactedAfterSeal).toEqual([published.publicNumber]);

    const res = await download(new Request("http://localhost/archive/1/download"), {
      params: Promise.resolve({ edition: String(edition) }),
    });
    const text = await res.text();
    expect(res.headers.get("X-Archive-Hash")).toBe(fingerprint);
    expect(res.headers.get("X-Archive-Redacted-After-Seal")).toBe(String(published.publicNumber));
    expect(text).not.toContain(SECRET);
    expect(JSON.parse(text).redactedAfterSeal).toEqual([published.publicNumber]);
  });
});

describe("ArchiveVerifyView after a post-seal removal", () => {
  it("says the sealed copy matches and names what the download withholds", () => {
    render(
      <ArchiveVerifyView
        editionNumber={1}
        title="THE WALL"
        totalMessages={2}
        finalizedAt="2026-12-02T00:05:00.000Z"
        archiveHash={"a".repeat(64)}
        merkleRoot={"b".repeat(64)}
        matches
        frozen
        redactedAfterSeal={[7]}
      />,
    );
    expect(screen.getByText("Verified archive")).toBeInTheDocument();
    expect(screen.getByText("The sealed copy matches this fingerprint.")).toBeInTheDocument();
    expect(screen.getByTestId("redacted-after-seal")).toHaveTextContent(/One sentence was removed.*#7/);
  });
});
