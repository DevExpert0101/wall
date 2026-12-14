import { BRAND } from "@/lib/brand";

export const APP_NAME = BRAND.wordmark;
export const TAGLINE = "ONE WEEK. ONE DOLLAR. ONE SENTENCE.";
export const ARCHIVAL_TAGLINE = "ONE DAY. ONE DOLLAR. ONE SENTENCE.";
export const ARCHIVAL_REMOVAL_TEXT = "Message removed under archive policy.";
export const HERO_PITCH = [
  "A new Wall opens for each event, usually for one week.",
  "Anyone can read it.",
  "$1 writes one sentence.",
  "When the clock hits zero, no one can add another word.",
] as const;

export const SUPPORTING_COPY = HERO_PITCH.join(" ");
export const WEEKLY_WALL_MINUTES = 7 * 24 * 60;

export const MESSAGE_MAX_GRAPHEMES = 140;
/** A sentence may be signed; the name is optional and at most this long. */
export const AUTHOR_NAME_MAX = 40;
export const MESSAGE_DB_MAX_CHARS = 560;
export const PRICE_USDC = "1.00";
export const PRICE_USDC_ATOMIC = BigInt(1_000_000);
export const CURRENCY = "USDC";
/** A checkout (and its deposit address) lives 30 minutes. */
export const PAYMENT_INTENT_TTL_SECONDS = 30 * 60;
export const REACTION_TYPE = "fire";

/**
 * Payment: exactly 1.00 USDT or USDC on BNB Smart Chain, sent straight to the
 * treasury. Both tokens use 18 decimals on BSC. The testnet tokens are the
 * ones the official BNB Chain testnet faucet hands out.
 */
export const STABLECOINS = {
  bsc: {
    USDT: "0x55d398326f99059fF775485246999027B3197955",
    USDC: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
  },
  "bsc-testnet": {
    USDT: "0x337610d27c682E347C9cD60BD4b3b107C9d34dDd",
    USDC: "0x64544969ed7EBf5f083679233325356EbE738930",
  },
} as const;

export type StablecoinSymbol = "USDT" | "USDC";
export const STABLECOIN_DECIMALS = 18;
/** 1.00 of a BSC stablecoin, in its smallest unit (18 decimals). */
export const PRICE_ONCHAIN_ATOMIC = BigInt(10) ** BigInt(STABLECOIN_DECIMALS);
/** What a payment intent records: one US dollar in a stablecoin. */
export const PAYMENT_CURRENCY = "USD";

export const CHAIN_IDS = {
  bsc: 56,
  "bsc-testnet": 97,
} as const;

export const DEFAULT_RPC_URLS = {
  bsc: "https://bsc-dataseed.bnbchain.org",
  "bsc-testnet": "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
} as const;

export const EXPLORER_URLS = {
  bsc: "https://bscscan.com",
  "bsc-testnet": "https://testnet.bscscan.com",
} as const;

export type PaymentNetworkName = keyof typeof CHAIN_IDS;
/** @deprecated kept so older imports compile; the network is BNB Smart Chain. */
export type BaseNetwork = PaymentNetworkName;

export const CANONICAL_SORTS = ["rising", "hot", "new", "random", "gems", "final"] as const;
export type MessageSort = (typeof CANONICAL_SORTS)[number];
export const SORTS = [...CANONICAL_SORTS, "trending", "hour"] as const;
export type AcceptedSort = (typeof SORTS)[number];

export function resolveMessageSort(sort: string | undefined): MessageSort {
  if (sort === "trending" || sort === "hour" || sort === "rising") return "rising";
  if (sort === "hot" || sort === "new" || sort === "random" || sort === "gems" || sort === "final") {
    return sort;
  }
  return "rising";
}

export const REPORT_CATEGORIES = [
  "hate",
  "harassment",
  "sexual",
  "spam",
  "illegal",
  "other",
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const FEEDBACK_CATEGORIES = ["product", "bug", "other"] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  product: "The site",
  bug: "Something broken",
  other: "Other",
};

export const REPORT_CATEGORY_LABELS: Record<ReportCategory, string> = {
  hate: "Hate",
  harassment: "Harassment",
  sexual: "Sexual content",
  spam: "Spam",
  illegal: "Illegal content",
  other: "Other",
};

export const MODERATION_REASON_CODES = [
  "hate",
  "harassment",
  "sexual",
  "spam",
  "illegal",
  "doxxing",
  "other",
] as const;
export type ModerationReasonCode = (typeof MODERATION_REASON_CODES)[number];

export const MODERATION_REASON_LABELS: Record<ModerationReasonCode, string> = {
  hate: "Hate",
  harassment: "Harassment",
  sexual: "Sexual content",
  spam: "Spam",
  illegal: "Illegal content",
  doxxing: "Doxxing / private data",
  other: "Other",
};
