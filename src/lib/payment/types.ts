export type PaymentNetwork = "bsc" | "bsc-testnet";

export type PaymentIntentSnapshot = {
  id: string;
  eventId: string;
  amount: string;
  currency: "USD";
  network: PaymentNetwork;
  recipientWallet: string;
  expiresAt: string;
  messageHash: string;
};

export type CheckoutRequest = {
  amount: string;
  recipient: `0x${string}`;
  network: PaymentNetwork;
  chainId: number;
};

export type VerifiedPayment = {
  id: string;
  status: "completed";
  sender: string;
  recipient: string;
  amount: string;
  network: PaymentNetwork;
  /** which stablecoin paid (USDT or USDC) */
  token: "USDT" | "USDC";
};

export type OnchainPayment = {
  found: boolean;
  pending: boolean;
  receiptFailed: boolean;
  chainId: number | null;
  sender: `0x${string}` | null;
  recipient: `0x${string}` | null;
  amountAtomic: bigint | null;
  minedAt: number | null;
  token: "USDT" | "USDC" | null;
};

export type SdkPaymentStatus = {
  status: "pending" | "completed" | "failed" | "not_found" | string;
  sender?: string;
  recipient?: string;
  amount?: string;
};

/**
 * Server-side verifier. Checkout lives in the browser.
 * Implementations must not treat a client `success` flag as proof.
 */
export interface CryptoPaymentProvider {
  readonly id: string;
  readonly currency: "USD";
  readonly network: PaymentNetwork;
  readonly amount: string;
  recipient(): `0x${string}`;
  verify(input: {
    paymentId: string;
    expectedAmount: string;
    expectedRecipient: `0x${string}`;
    expectedNetwork: PaymentNetwork;
    intentCreatedAt?: string;
  }): Promise<VerifiedPayment>;
}
