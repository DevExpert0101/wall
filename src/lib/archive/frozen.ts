import {
  archiveBodyOf,
  serializeCanonicalArchive,
  type CanonicalArchive,
  type SealedArchive,
} from "@/lib/archive/canonical";
import { sha256Hex } from "@/lib/crypto";
import type { PublicMessage } from "@/lib/types";

/**
 * ISSUE-012: the exact bytes that were fingerprinted at seal time. Stored once and
 * never rebuilt, so a removal after the seal cannot change what the seal proves.
 */
export type FrozenArchive = {
  text: string;
  archiveHash: string;
};

export function freezeArchive(sealed: SealedArchive): FrozenArchive {
  const text = serializeCanonicalArchive(archiveBodyOf(sealed));
  return { text, archiveHash: sha256Hex(text) };
}

/** Parse a frozen archive, refusing bytes that no longer hash to their fingerprint. */
export function readFrozenArchive(frozen: FrozenArchive): SealedArchive {
  const actual = sha256Hex(frozen.text);
  if (actual !== frozen.archiveHash) {
    throw new Error("The stored sealed archive does not match its fingerprint.");
  }
  const body = JSON.parse(frozen.text) as CanonicalArchive;
  return { ...body, archiveHash: frozen.archiveHash };
}

/** Public numbers that were visible when sealed and have been removed since. */
export function removedAfterSeal(sealed: CanonicalArchive, current: PublicMessage[]): number[] {
  const removedNow = new Set(current.filter((message) => message.isRemoved).map((message) => message.publicNumber));
  return sealed.messages
    .filter((message) => !message.isRemoved && removedNow.has(message.publicNumber))
    .map((message) => message.publicNumber)
    .sort((a, b) => a - b);
}

export type RedactedArchive = CanonicalArchive & {
  /** Sentences removed by stewardship after the seal. Their text is withheld here. */
  redactedAfterSeal: number[];
};

/**
 * The public download when sentences were removed after the seal: their text is
 * withheld, so this copy no longer hashes to the fingerprint. The sealed bytes are
 * kept privately and `/verify` still checks them.
 */
export function redactAfterSeal(body: CanonicalArchive, publicNumbers: number[]): RedactedArchive {
  const withheld = new Set(publicNumbers);
  return {
    ...body,
    messages: body.messages.map((message) =>
      withheld.has(message.publicNumber) ? { ...message, text: "", isRemoved: true } : message,
    ),
    redactedAfterSeal: [...withheld].sort((a, b) => a - b),
  };
}
