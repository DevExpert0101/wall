import { PAYMENT_CURRENCY, PRICE_USDC } from "@/lib/constants";
import { getNetwork, getTreasuryAddress } from "@/lib/env";
import { assertExpectedNetwork, evaluatePaymentProof, normalizePaymentId } from "@/lib/payment/evaluate";
import { loadOnchainStablecoinPayment } from "@/lib/payment/onchain";
import type { CryptoPaymentProvider, PaymentNetwork, VerifiedPayment } from "@/lib/payment/types";

/** Verifies a $1 USDT or USDC payment on BNB Smart Chain, from the chain itself. */
export class BscStablecoinProvider implements CryptoPaymentProvider {
  readonly id = "bsc-stablecoin";
  readonly currency = PAYMENT_CURRENCY;
  readonly amount = PRICE_USDC;
  readonly network: PaymentNetwork;

  constructor(network: PaymentNetwork = getNetwork()) {
    this.network = network;
  }

  recipient(): `0x${string}` {
    return getTreasuryAddress();
  }

  async verify(input: {
    paymentId: string;
    expectedAmount: string;
    expectedRecipient: `0x${string}`;
    expectedNetwork: PaymentNetwork;
    intentCreatedAt?: string;
  }): Promise<VerifiedPayment> {
    assertExpectedNetwork(input.expectedNetwork, this.network);
    const paymentId = normalizePaymentId(input.paymentId);
    const onchain = await loadOnchainStablecoinPayment({
      paymentId,
      network: input.expectedNetwork,
      treasury: input.expectedRecipient,
    });
    return evaluatePaymentProof({
      paymentId,
      expectedAmount: input.expectedAmount,
      expectedRecipient: input.expectedRecipient,
      expectedNetwork: input.expectedNetwork,
      onchain,
      intentCreatedAt: input.intentCreatedAt,
    });
  }
}

/** @deprecated the old name; payments are on BNB Smart Chain now. */
export const BaseUSDCProvider = BscStablecoinProvider;

export function getPaymentProvider(): CryptoPaymentProvider {
  return new BscStablecoinProvider();
}
