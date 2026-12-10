/**
 * Shared payment processing and provider-integration boundary (not connected).
 *
 * TODO: implement provider adapters, payment intent/charge creation,
 * status reconciliation, and idempotent processing here.
 * No payment provider is integrated and no transactions are processed.
 */
export type PaymentProviderStatus = {
  connected: false;
  provider: null;
};

export function getPaymentProviderStatus(): PaymentProviderStatus {
  return { connected: false, provider: null };
}

export * from "./links";
