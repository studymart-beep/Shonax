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
   * `percentage_charge` at subaccount creation/update) and is never sent in
   * transaction initialization.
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
  /**
   * Amount the merchant requested (Paystack `requested_amount`). When the
   * Paystack account is configured to pass fees to the customer this equals
   * the amount SHONAX initialized, while `amountMinor` is the fee-inclusive
   * total the customer actually paid.
   */
  requestedAmountMinor?: number | null;
  /** Fee-inclusive total the customer actually paid, when reported. */
  chargedAmountMinor?: number | null;
  /** Actual fee charged by the provider, when it reports one. */
  feeMinor?: number | null;
};

export type VerifiedWebhookEvent = {
  providerEventId: string;
  eventType: string;
  paymentReference: string | null;
  providerPaymentId: string | null;
  payload: Record<string, unknown>;
  /** Normalized event family, so callers do not parse event name strings. */
  eventKind?: "charge" | "refund" | "dispute" | "other";
  /** Refund reference/id carried by refund events. */
  refundReference?: string | null;
  refundId?: string | null;
  /** Dispute id carried by dispute events. */
  disputeId?: string | null;
  /** Amount/currency carried by refund or dispute events. */
  amountMinor?: number | null;
  currency?: string | null;
  providerStatus?: string | null;
  resolution?: string | null;
};

export type RefundRequest = {
  providerPaymentId: string;
  amountMinor: number;
  currency: string;
  reason: string | null;
  /** Deterministic SHONAX refund reference, echoed back by the provider. */
  reference?: string;
};

export type ProviderRefundResult = {
  providerRefundId: string;
  status: string;
  reference?: string | null;
};

export type ProviderBank = {
  code: string;
  name: string;
};

export type ProviderSubaccountLookup = {
  success: boolean;
  subaccountCode?: string;
  error?: string;
};

/**
 * One settlement paid by the provider to a merchant subaccount.
 * Amounts are integer minor units, exactly as the provider reports them.
 */
export type ProviderSettlement = {
  id: string;
  /** Provider lifecycle: pending, success or failed. */
  status: string;
  currency: string;
  totalAmountMinor: number;
  effectiveAmountMinor: number;
  settlementDate: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

/** One customer transaction that makes up a settlement. */
export type ProviderSettlementTransaction = {
  id: string;
  /** The transaction reference SHONAX sent at initialization. */
  reference: string;
  amountMinor: number;
  currency: string;
  status: string;
};

export type ListSettlementsInput = {
  subaccountCode: string;
  status?: "pending" | "success" | "failed";
  from?: string;
  to?: string;
  perPage?: number;
  page?: number;
};

export type ProviderSettlementList = {
  success: boolean;
  settlements?: ProviderSettlement[];
  error?: string;
};

export type ProviderSettlementTransactionList = {
  success: boolean;
  transactions?: ProviderSettlementTransaction[];
  /** Total pages reported by the provider for this settlement. */
  pageCount?: number;
  error?: string;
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
  /** Settlement banks supported by the provider, for a merchant picker. */
  listBanks?(currency: string): Promise<{
    success: boolean;
    banks?: ProviderBank[];
    error?: string;
  }>;
  /**
   * Find an already-created settlement subaccount for a bank/account pair.
   * Used to make onboarding retry-safe: a retry after a lost response or a
   * failed local save adopts the provider's existing subaccount instead of
   * creating a duplicate.
   */
  findPaystackSubaccount?(input: {
    bankName: string;
    accountNumber: string;
  }): Promise<ProviderSubaccountLookup>;
  createPaystackSubaccount?(ownerId: string, bankName: string, accountName: string, accountNumber: string, percentageCharge?: number): Promise<{ success: boolean; subaccountCode?: string; error?: string }>;
  /**
   * Update an existing settlement subaccount and re-fetch it from the
   * provider. Success is only reported when the provider confirms the new
   * bank details; the caller persists nothing otherwise.
   */
  updatePaystackSubaccount?(input: {
    subaccountCode: string;
    bankName: string;
    accountName: string;
    accountNumber: string;
    percentageCharge?: number;
  }): Promise<{
    success: boolean;
    subaccountCode?: string;
    verifiedAccountNumber?: string;
    verifiedBankName?: string;
    error?: string;
  }>;
  /**
   * Authoritative settlements paid to one merchant subaccount. Used only to
   * confirm that a merchant's existing split share was settled; it never
   * initiates a transfer.
   */
  listSettlements?(input: ListSettlementsInput): Promise<ProviderSettlementList>;
  /** The transactions belonging to one settlement, page by page. */
  listSettlementTransactions?(
    settlementId: string,
    options?: { perPage?: number; page?: number },
  ): Promise<ProviderSettlementTransactionList>;
}
