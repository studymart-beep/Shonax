import type { PaymentStatus } from "../../contracts/index.js";

export type InitializePaymentInput = {
  reference: string;
  amountMinor: number;
  currency: string;
  description: string;
  customerEmail: string | null;
  successUrl: string;
  cancelUrl: string;
  /**
   * Merchant subaccount code for split payments. The platform commission
   * percentage is configured on the subaccount itself (Paystack
   * `percentage_charge` at subaccount creation/update) and must never be
   * sent in transaction initialization.
   */
  subaccountCode?: string;
};

export type InitializedPayment = {
  providerPaymentId: string;
  checkoutUrl: string;
};

export type VerifiedProviderPayment = {
  providerPaymentId: string;
  status: PaymentStatus;
  providerStatus: string;
  amountMinor: number;
  currency: string;
  /** Channel returned by the provider, e.g. card, bank_transfer, mobile_money. */
  paymentMethod?: string | null;
  /** Provider-side transaction reference when it differs from the lookup key. */
  providerReference?: string | null;
};

export type VerifiedWebhookEvent = {
  providerEventId: string;
  eventType: string;
  paymentReference: string | null;
  providerPaymentId: string | null;
  payload: Record<string, unknown>;
};

export type RefundRequest = {
  providerPaymentId: string;
  amountMinor: number;
  currency: string;
  reason: string | null;
};

export type ProviderRefundResult = {
  providerRefundId: string;
  status: string;
};

/**
 * Provider-neutral payment contract.
 *
 * A provider may only mark a payment successful after a server-to-server
 * verification or an authenticated webhook signature check. Browser callbacks
 * are never treated as payment confirmation.
 */
export interface PaymentProvider {
  readonly name: string;
  readonly configured: boolean;
  initializePayment(input: InitializePaymentInput): Promise<InitializedPayment>;
  verifyPayment(providerPaymentId: string): Promise<VerifiedProviderPayment>;
  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<VerifiedWebhookEvent>;
  refund(request: RefundRequest): Promise<ProviderRefundResult>;
  /** Current provider-side status for a previously created refund. */
  getRefundStatus?(providerRefundId: string): Promise<ProviderRefundResult>;
  resolveBankAccount?(ownerId: string, bankName: string, accountNumber: string): Promise<{ success: boolean; verifiedAccountName?: string; error?: string }>;
  createPaystackSubaccount?(ownerId: string, bankName: string, accountName: string, accountNumber: string, percentageCharge?: number): Promise<{ success: boolean; subaccountCode?: string; error?: string }>;
}
