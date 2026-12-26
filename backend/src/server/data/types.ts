import type {
  AccountProfile,
  AccountSettings,
  AdminFinancialSummary,
  AdminMerchantTotals,
  AdminNotification,
  AdminOverview,
  AdminPaymentLinkStats,
  AdminPayoutStatusSummary,
  AdminUser,
  AuditLog,
  CheckoutSubmission,
  CheckoutUploadSummary,
  Commission,
  ComplianceRecord,
  Customer,
  DashboardOverview,
  DashboardSummary,
  Dispute,
  FxQuote,
  LinkPayment,
  NotificationCategory,
  NotificationDeliveryRecord,
  NotificationDeliveryStatus,
  NotificationList,
  Pagination,
  PaymentLink,
  PaymentLinkAuditEntry,
  PaymentLinkField,
  PaymentLinkStats,
  PaymentLinkSummary,
  PaymentStatus,
  Payout,
  PayoutAccount,
  PayoutStatusTotal,
  PlatformSettings,
  ProviderEvent,
  Refund,
  ReportSummary,
  RevenueRange,
  RevenueSeries,
  Transaction,
} from "../../contracts/index.js";

export type ListOptions = {
  limit: number;
  offset: number;
  search?: string;
  status?: string;
  from?: string;
  to?: string;
};

/** Extra server-side filters used only by administrator listings. */
export type AdminListOptions = ListOptions & {
  ownerId?: string;
  ownerIds?: string[];
  action?: string;
  actorId?: string;
  actorRole?: string;
  resourceType?: string;
};

export type ListResult<T> = {
  items: T[];
  total: number;
};

/** Settlement-ledger row that still needs provider confirmation. */
export type PendingPayoutRecord = {
  id: string;
  ownerId: string;
  reference: string;
  amountMinor: number;
  currency: string;
  status: "pending" | "processing";
  createdAt: string;
};

/** Authoritative settlement evidence for one existing payout. */
export type MarkPayoutSettledInput = {
  payoutId: string;
  settlementId: string;
  settlementReference: string;
  settlementTransactionId: string;
  settledAt: string;
  settlementAmountMinor: number;
  settlementCurrency: string;
  paymentReference: string;
};

export type MarkPayoutSettledResult = {
  /** `already_settled` means the same settlement was stored before. */
  outcome: "updated" | "already_settled" | "skipped";
  payout: Payout | null;
};

export type CreateAdminNotificationInput = {
  category: string;
  title: string;
  body: string;
  metadata: Record<string, unknown>;
  /** Unique per real-world event; replays return `created: false`. */
  dedupeKey: string;
};

export type PaymentLinkInput = {
  code: string;
  /** Optional branded public slug; generated from the title when omitted. */
  slug?: string | null;
  title: string;
  description: string | null;
  amountMinor: number;
  currency: string;
  customFields: PaymentLinkField[];
  collectName: boolean;
  collectEmail: boolean;
  collectPhone: boolean;
  expiresAt: string | null;
  status: "active" | "disabled";
};

export type PaymentLinkUpdate = Partial<PaymentLinkInput>;

export type StoredPayment = {
  id: string;
  ownerId: string;
  paymentLinkId: string | null;
  customerId: string | null;
  reference: string;
  provider: string;
  providerPaymentId: string | null;
  providerStatus: string | null;
  checkoutUrl: string | null;
  amountMinor: number;
  currency: string;
  baseAmountMinor: number | null;
  baseCurrency: string | null;
  fxQuoteId: string | null;
  fxRate: number | null;
  fxRateSource: string | null;
  fxRateAt: string | null;
  paymentMethod: string | null;
  status: PaymentStatus;
  /**
   * Merchant transaction value. amount_minor is what SHONAX sent to the
   * provider; when Paystack adds its fee on top at checkout the customer pays
   * more, but that is never part of the merchant amount. Null on historical
   * rows means "amount_minor".
   */
  netAmountMinor: number | null;
  /** Fee-inclusive total the customer actually paid, from verification. */
  providerChargedMinor: number | null;
  /** Actual provider fee captured at verification, when reported. */
  providerFeeMinor: number | null;
  /** Split rate snapshot used when the charge was initialized. */
  commissionRateBps: number | null;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  description: string;
  idempotencyKey: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreatePaymentInput = {
  ownerId: string;
  paymentLinkId: string | null;
  customerId: string | null;
  reference: string;
  provider: string;
  amountMinor: number;
  currency: string;
  baseAmountMinor: number | null;
  baseCurrency: string | null;
  fxQuoteId: string | null;
  fxRate: number | null;
  fxRateSource: string | null;
  fxRateAt: string | null;
  status: PaymentStatus;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  description: string;
  idempotencyKey: string | null;
  customFieldResponses: Record<string, string>;
  /** Merchant transaction value; defaults to amountMinor. */
  netAmountMinor?: number;
  /** Split rate snapshot used for this charge. */
  commissionRateBps?: number;
};

export type FxQuoteRecord = FxQuote & {
  ownerId: string;
  consumedPaymentId: string | null;
  markupBps: number;
};

export type CreateFxQuoteInput = {
  ownerId: string;
  paymentLinkId: string;
  baseCurrency: string;
  baseAmountMinor: number;
  quoteCurrency: string;
  rate: number;
  markupBps: number;
  convertedAmountMinor: number;
  source: string;
  sourceTimestamp: string;
  expiresAt: string;
};

export type ExchangeRateSnapshotInput = {
  provider: string;
  baseCurrency: string;
  rates: Record<string, number>;
  sourceTimestamp: string;
  nextUpdateAt: string | null;
  fetchedAt: string;
};

export type StoredExchangeRateSnapshot = ExchangeRateSnapshotInput & {
  id: string;
};

export type ProviderEventInput = {
  provider: string;
  providerEventId: string;
  eventType: string;
  payload: Record<string, unknown>;
  signatureVerified: boolean;
};

export type ProviderEventRecord = {
  id: string;
  duplicate: boolean;
  /** Set when a duplicate event was already fully processed. */
  processedAt?: string | null;
  /** Prior processing error when a duplicate event previously failed. */
  processingError?: string | null;
};

export type AuditInput = {
  actorId: string | null;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  userAgent: string | null;
};

export type CreateNotificationInput = {
  ownerId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  metadata: Record<string, unknown>;
  dedupeKey: string;
  /** Whether this record should appear in the in-app notification center. */
  inApp: boolean;
};

export type CreateNotificationResult = {
  id: string;
  created: boolean;
};

export type NotificationDeliveryInput = {
  notificationId: string;
  ownerId: string;
  channel: "email";
  recipient: string;
  subject: string;
  body: string;
  status: NotificationDeliveryStatus;
  lastError: string | null;
  nextAttemptAt: string;
  /** Call-to-action link stored with the delivery so retries keep it. */
  actionUrl?: string | null;
  actionLabel?: string | null;
};

export type NotificationDeliveryUpdate = {
  id: string;
  status: NotificationDeliveryStatus;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: string;
  providerMessageId: string | null;
};

export type RecoveryCodeRecord = {
  id: string;
  codeHash: string;
  createdAt: string;
};

export type CustomerInput = {
  ownerId: string;
  name: string;
  email: string | null;
  phone: string | null;
};

export type PublicPaymentLinkRecord = {
  link: PaymentLink;
  businessName: string;
  ownerId: string;
};

export type CheckoutUploadRecord = {
  id: string;
  ownerId: string;
  paymentLinkId: string;
  submissionId: string | null;
  paymentId: string | null;
  fieldId: string;
  storagePath: string;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  status: "pending" | "verified" | "rejected";
  checksumSha256: string | null;
  createdAt: string;
  verifiedAt: string | null;
  expiresAt: string;
};

export type CreateCheckoutUploadInput = {
  ownerId: string;
  paymentLinkId: string;
  fieldId: string;
  storagePath: string;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  expiresAt: string;
};

export type CheckoutSubmissionInput = {
  ownerId: string;
  paymentLinkId: string;
  paymentId: string | null;
  idempotencyKey: string | null;
  formVersion: number;
  fieldSnapshot: PaymentLinkField[];
  answers: Record<string, string | string[]>;
  customerName: string | null;
  customerEmail: string;
  customerPhone: string | null;
  amountMinor: number;
  currency: string;
};

/** One payment row used by the per-link report export. */
export type PaymentLinkExportPayment = {
  id: string;
  reference: string;
  status: PaymentStatus;
  amountMinor: number;
  currency: string;
  baseAmountMinor: number | null;
  baseCurrency: string | null;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  paymentMethod: string | null;
  /** Answers copied into the payment metadata at checkout time. */
  customFields: Record<string, string>;
  /** Sum of succeeded refunds for this payment. */
  refundedMinor: number;
  /** SHONAX commission accrued for this payment (per-link report only). */
  commissionMinor: number;
  createdAt: string;
  verifiedAt: string | null;
};

/** One append-only refund/dispute/fee ledger entry. */
export type FinancialAdjustmentInput = {
  /** Deterministic key; a replay of the same event is ignored. */
  adjustmentKey: string;
  paymentId: string;
  ownerId: string;
  refundId?: string | null;
  disputeId?: string | null;
  kind:
    | "refund"
    | "dispute_hold"
    | "dispute_reversal"
    | "dispute_loss"
    | "processing_fee_variance";
  party: "merchant" | "platform";
  /** Signed from the party's perspective: positive credits, negative debits. */
  amountMinor: number;
  currency: string;
  status?: "pending" | "applied" | "reversed";
  providerReference?: string | null;
  metadata?: Record<string, unknown>;
};

export type FinancialAdjustment = Required<
  Pick<
    FinancialAdjustmentInput,
    | "adjustmentKey"
    | "paymentId"
    | "ownerId"
    | "kind"
    | "party"
    | "amountMinor"
    | "currency"
    | "status"
    | "metadata"
  >
> & {
  id: string;
  refundId: string | null;
  disputeId: string | null;
  providerReference: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StoredRefund = {
  id: string;
  paymentId: string;
  ownerId: string;
  amountMinor: number;
  currency: string;
  status: string;
  reason: string | null;
  providerRefundId: string | null;
  providerRefundReference: string | null;
  createdAt: string;
};

export type DisputeRecord = {
  id: string;
  paymentId: string;
  ownerId: string;
  providerDisputeId: string | null;
  status: string;
  resolution: string | null;
  amountMinor: number;
  currency: string;
  reason: string | null;
};

/** Immutable checkout snapshot attached to a payment. */
export type CheckoutSubmissionSnapshot = {
  id: string;
  paymentId: string;
  fieldSnapshot: PaymentLinkField[];
  answers: Record<string, string | string[]>;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  createdAt: string;
};

export type ReportRange = {
  from: string;
  to: string;
  currency: string;
};

export interface DataStore {
  checkHealth(): Promise<boolean>;

  getProfile(userId: string): Promise<AccountProfile | null>;
  updateProfile(
    userId: string,
    patch: { fullName: string; phone: string; businessName: string | null },
  ): Promise<AccountProfile | null>;

  getAccountSettings(userId: string): Promise<AccountSettings>;
  updateAccountSettings(
    userId: string,
    patch: Partial<
      Pick<
        AccountSettings,
        "payoutCurrency" | "timezone" | "notificationsEnabled"
      >
    > & {
      notificationPreferences?: Partial<AccountSettings["notificationPreferences"]>;
    },
  ): Promise<AccountSettings>;

  getDashboardSummary(
    ownerId: string,
    currency: string,
  ): Promise<DashboardSummary>;

  getDashboardOverview(
    ownerId: string,
    currency: string,
    range: RevenueRange,
  ): Promise<DashboardOverview>;

  listPaymentLinks(ownerId: string, options: ListOptions): Promise<ListResult<PaymentLink>>;
  getPaymentLink(ownerId: string, id: string): Promise<PaymentLink | null>;
  createPaymentLink(ownerId: string, input: PaymentLinkInput): Promise<PaymentLink>;
  updatePaymentLink(
    ownerId: string,
    id: string,
    patch: PaymentLinkUpdate,
  ): Promise<PaymentLink | null>;
  /**
   * Permanently remove a link row. Callers must first verify that it has no
   * payment history, because checkout submissions cascade with the link.
   */
  removePaymentLink(ownerId: string, id: string): Promise<boolean>;
  getPublicPaymentLink(code: string): Promise<PublicPaymentLinkRecord | null>;
  /** Resolve the branded `/p/<slug>` alias. */
  getPublicPaymentLinkBySlug(
    slug: string,
  ): Promise<PublicPaymentLinkRecord | null>;
  getPaymentLinksSummary(ownerId: string): Promise<PaymentLinkSummary>;

  getPaymentLinkStats(ownerId: string, id: string): Promise<PaymentLinkStats | null>;
  listPaymentLinkStats(
    ownerId: string,
    linkIds: string[],
  ): Promise<Record<string, PaymentLinkStats>>;
  listPaymentLinkPayments(
    ownerId: string,
    linkId: string,
    options: ListOptions,
  ): Promise<ListResult<LinkPayment>>;
  listPaymentLinkAudit(
    ownerId: string,
    linkId: string,
    limit: number,
  ): Promise<PaymentLinkAuditEntry[]>;

  listPaymentLinkSubmissions(
    ownerId: string,
    linkId: string,
    limit: number,
  ): Promise<CheckoutSubmission[]>;

  listPaymentLinkExportPayments(
    ownerId: string,
    linkId: string,
    options: { statuses: PaymentStatus[]; limit: number; offset: number },
  ): Promise<ListResult<PaymentLinkExportPayment>>;
  listCheckoutSubmissionSnapshots(
    ownerId: string,
    linkId: string,
    paymentIds: string[],
  ): Promise<CheckoutSubmissionSnapshot[]>;

  createCheckoutSubmission(input: CheckoutSubmissionInput): Promise<{
    id: string;
    created: boolean;
  }>;
  attachCheckoutSubmissionPayment(input: {
    ownerId: string;
    submissionId: string;
    paymentId: string;
  }): Promise<void>;

  createCheckoutUpload(input: CreateCheckoutUploadInput): Promise<CheckoutUploadRecord>;
  getCheckoutUpload(id: string): Promise<CheckoutUploadRecord | null>;
  getOwnedCheckoutUpload(
    ownerId: string,
    linkId: string,
    uploadId: string,
  ): Promise<CheckoutUploadRecord | null>;
  markCheckoutUploadVerified(input: {
    id: string;
    contentType: string;
    sizeBytes: number;
    checksumSha256: string;
  }): Promise<void>;
  markCheckoutUploadRejected(id: string): Promise<void>;
  claimCheckoutUploads(input: {
    ownerId: string;
    linkId: string;
    submissionId: string;
    uploadIds: string[];
  }): Promise<string[]>;
  attachCheckoutUploadsToPayment(input: {
    ownerId: string;
    submissionId: string;
    paymentId: string;
  }): Promise<void>;
  listExpiredPendingUploads(
    before: string,
    limit: number,
  ): Promise<Array<Pick<CheckoutUploadRecord, "id" | "storagePath">>>;
  /** Uploads owned by this merchant and link, used before permanent deletion. */
  listCheckoutUploadsForLink(
    ownerId: string,
    linkId: string,
  ): Promise<Array<Pick<CheckoutUploadRecord, "id" | "storagePath">>>;
  deleteCheckoutUpload(id: string): Promise<void>;

  createFxQuote(input: CreateFxQuoteInput): Promise<FxQuoteRecord>;
  getFxQuote(id: string): Promise<FxQuoteRecord | null>;
  /** Atomically consume a quote. Returns false when another payment won the race. */
  consumeFxQuote(id: string, paymentId: string): Promise<boolean>;
  saveExchangeRateSnapshot(
    input: ExchangeRateSnapshotInput,
  ): Promise<StoredExchangeRateSnapshot>;
  getLatestExchangeRateSnapshot(
    provider: string,
    baseCurrency: string,
  ): Promise<StoredExchangeRateSnapshot | null>;

  listTransactions(
    ownerId: string,
    options: ListOptions,
  ): Promise<ListResult<Transaction>>;
  /**
   * Currency of the merchant's most recent payment, used so a dashboard
   * aggregate is labelled in the currency the merchant actually collects
   * (e.g. ₦) instead of a stale payout-currency default.
   */
  getPrimaryPaymentCurrency(ownerId: string): Promise<string | null>;
  getTransaction(ownerId: string, id: string): Promise<Transaction | null>;

  listCustomers(ownerId: string, options: ListOptions): Promise<ListResult<Customer>>;
  listPayouts(ownerId: string, options: ListOptions): Promise<ListResult<Payout>>;
  /** Per-currency, per-status payout totals for one merchant. */
  payoutTotalsByCurrency(ownerId: string): Promise<PayoutStatusTotal[] | null>;
  /**
   * Settlement rows still waiting for provider confirmation, oldest first.
   * Used by the settlement reconciliation sweep; scoped by owner when given.
   */
  listPendingPayouts(options: {
    limit: number;
    ownerId?: string;
    createdAfterIso?: string;
  }): Promise<PendingPayoutRecord[]>;
  /** The ledger payout created for one payment reference, scoped to its owner. */
  getPayoutByOwnerReference(
    ownerId: string,
    reference: string,
  ): Promise<Payout | null>;
  /**
   * Idempotent, compare-and-set confirmation that the provider settled this
   * payout. Never downgrades a failed/cancelled row and never overwrites a
   * different settlement reference.
   */
  markPayoutSettled(
    input: MarkPayoutSettledInput,
  ): Promise<MarkPayoutSettledResult>;
  getReportSummary(ownerId: string, range: ReportRange): Promise<ReportSummary>;

  findOrCreateCustomer(ownerId: string, input: CustomerInput): Promise<string | null>;
  createPayment(input: CreatePaymentInput): Promise<StoredPayment>;
  getPaymentByReference(reference: string): Promise<StoredPayment | null>;
  getPaymentByProviderReference(
    provider: string,
    providerPaymentId: string,
  ): Promise<StoredPayment | null>;
  markPaymentVerified(input: {
    paymentId: string;
    status: PaymentStatus;
    providerPaymentId: string | null;
    providerStatus: string | null;
    paymentMethod?: string | null;
    /**
     * Compare-and-set guard: the update only applies when the payment is
     * still in this status. Concurrent webhook/callback/sweep writers can
     * then never overwrite a verified outcome with a stale one.
     */
    expectedStatus?: PaymentStatus;
  }): Promise<boolean>;
  setPaymentCheckout(input: {
    paymentId: string;
    providerPaymentId: string;
    checkoutUrl: string;
  }): Promise<void>;
  /**
   * Merchant payout account (incl. Paystack subaccount code).
   * `hasAccount:false` means no row exists; database errors are thrown
   * (503 database_unavailable), never disguised as "no account".
   */
  getPayoutAccount(
    userId: string,
  ): Promise<{ hasAccount: boolean; payout: PayoutAccount | null }>;
  upsertPayoutAccount(
    userId: string,
    patch: { bankName: string; accountNumber: string; verifiedAccountName: string; subaccountCode?: string | null },
  ): Promise<{ hasAccount: boolean; payout: PayoutAccount }>;
  confirmPayoutAccount(userId: string): Promise<void>;
  /**
   * Record the merchant's pending settlement share for a verified payment.
   * Idempotent per payment (payout_items.payment_id is unique). This is a
   * ledger record only; it performs no transfer.
   */
  recordSettlementForPayment(input: {
    paymentId: string;
    ownerId: string;
    reference: string;
    amountMinor: number;
    currency: string;
    provider: string;
    commissionBps: number;
  }): Promise<void>;
  getPaymentById(paymentId: string): Promise<StoredPayment | null>;
  /**
   * Non-terminal payments with a provider reference, created within the
   * given window, oldest first — the reconciliation sweep worklist.
   */
  listPendingPaymentsForReconciliation(input: {
    createdAfterIso: string;
    createdBeforeIso: string;
    limit: number;
  }): Promise<StoredPayment[]>;

  createCommission(input: {
    paymentId: string;
    ownerId: string;
    rateBps: number;
    amountMinor: number;
    currency: string;
  }): Promise<void>;

  /** Accrued commission amount for a payment, or null when none exists. */
  getCommissionForPayment(paymentId: string): Promise<number | null>;

  /**
   * Persist the provider's actual fee and fee-inclusive charged amount for a
   * payment. Reconciliation evidence only: it never changes commission or the
   * merchant settlement.
   */
  recordProviderFee(input: {
    paymentId: string;
    ownerId: string;
    currency: string;
    providerFeeMinor: number;
    providerChargedMinor: number | null;
  }): Promise<void>;

  /** Idempotent batch insert keyed by adjustment_key. */
  insertFinancialAdjustments(
    entries: FinancialAdjustmentInput[],
  ): Promise<void>;

  /** Move pending adjustments to a final state (applied/reversed). */
  setFinancialAdjustmentStatus(
    adjustmentKeys: string[],
    status: "applied" | "reversed",
  ): Promise<void>;

  listFinancialAdjustmentsForPayment(
    paymentId: string,
  ): Promise<FinancialAdjustment[]>;

  findRefundByProviderReference(
    providerReference: string,
    paymentId?: string,
  ): Promise<StoredRefund | null>;

  /** Oldest pending refund for a payment with this amount, for webhook matching. */
  findPendingRefundForPayment(
    paymentId: string,
    amountMinor: number,
  ): Promise<StoredRefund | null>;

  /** Insert or update the dispute for a payment (one per payment). */
  upsertDispute(input: {
    paymentId: string;
    ownerId: string;
    providerDisputeId: string | null;
    amountMinor: number;
    currency: string;
    status: string;
    reason: string | null;
    resolution?: string | null;
  }): Promise<DisputeRecord>;

  updateDispute(
    id: string,
    patch: { status?: string; resolution?: string | null },
  ): Promise<void>;

  recordProviderEvent(input: ProviderEventInput): Promise<ProviderEventRecord>;
  /**
   * Claim a previously-failed or in-flight duplicate event for reprocessing.
   * Returns true only for the caller that won the compare-and-set claim.
   */
  claimProviderEvent(id: string, previousError: string | null): Promise<boolean>;
  finishProviderEvent(
    id: string,
    status: "processed" | "failed",
    error?: string,
  ): Promise<void>;

  audit(input: AuditInput): Promise<void>;

  createNotification(input: CreateNotificationInput): Promise<CreateNotificationResult>;
  listNotifications(
    ownerId: string,
    options: { limit: number; offset: number },
  ): Promise<NotificationList>;
  markNotificationRead(ownerId: string, id: string): Promise<boolean>;
  markAllNotificationsRead(ownerId: string): Promise<number>;
  createNotificationDelivery(input: NotificationDeliveryInput): Promise<string>;
  updateNotificationDelivery(input: NotificationDeliveryUpdate): Promise<void>;
  /** Admin-only notifications; idempotent by dedupe key. */
  createAdminNotification(
    input: CreateAdminNotificationInput,
  ): Promise<CreateNotificationResult>;
  listAdminNotifications(options: {
    limit: number;
    offset: number;
    unreadOnly?: boolean;
  }): Promise<{ items: AdminNotification[]; total: number }>;
  adminNotificationUnreadCount(): Promise<number>;
  markAdminNotificationRead(id: string): Promise<boolean>;
  markAllAdminNotificationsRead(): Promise<number>;
  listDueNotificationDeliveries(
    nowIso: string,
    limit: number,
  ): Promise<NotificationDeliveryRecord[]>;

  replaceRecoveryCodes(ownerId: string, codeHashes: string[]): Promise<void>;
  listUnusedRecoveryCodes(ownerId: string): Promise<RecoveryCodeRecord[]>;
  consumeRecoveryCode(ownerId: string, id: string): Promise<boolean>;
  countUnusedRecoveryCodes(ownerId: string): Promise<number>;
  deleteRecoveryCodes(ownerId: string): Promise<void>;

  adminOverview(currency: string): Promise<AdminOverview>;
  adminFinancialSummary(currency: string): Promise<AdminFinancialSummary | null>;
  adminListUsers(options: ListOptions): Promise<ListResult<AdminUser>>;
  adminGetUser(userId: string): Promise<AdminUser | null>;
  adminUpdateUser(
    userId: string,
    patch: { fullName?: string; businessName?: string | null; accountType?: "individual" | "business" },
  ): Promise<void>;
  adminListTransactions(
    options: ListOptions,
  ): Promise<ListResult<Transaction & { ownerId: string; commissionMinor: number | null }>>;
  adminListPaymentLinks(
    options: AdminListOptions,
  ): Promise<ListResult<PaymentLink & { ownerId: string }>>;
  adminPaymentLinkStats(
    linkIds: string[],
  ): Promise<Record<string, AdminPaymentLinkStats>>;
  adminMerchantTotals(
    ownerIds: string[],
  ): Promise<Record<string, AdminMerchantTotals>>;
  profilesByIds(
    ids: string[],
  ): Promise<Record<string, { fullName: string; email: string; businessName: string | null }>>;
  adminListProviderEvents(options: ListOptions): Promise<ListResult<ProviderEvent>>;
  adminListCommissions(options: ListOptions): Promise<ListResult<Commission>>;
  adminListPayouts(options: AdminListOptions): Promise<ListResult<Payout & { ownerId: string }>>;
  /** Platform-wide payout totals per status for one currency. */
  adminPayoutSummary(currency: string): Promise<AdminPayoutStatusSummary[] | null>;
  /** Profile ids matching a merchant name/business/email search. */
  searchProfileIds(search: string): Promise<string[]>;
  /** Settlement bank details (masked) keyed by owner id. */
  payoutAccountsByOwnerIds(
    ownerIds: string[],
  ): Promise<
    Record<
      string,
      { bankName: string; accountNumber: string; verifiedAccountName: string | null }
    >
  >;
  adminListRefunds(options: ListOptions): Promise<ListResult<Refund>>;
  adminListDisputes(options: ListOptions): Promise<ListResult<Dispute>>;
  adminUpdateDispute(id: string, status: string): Promise<void>;
  adminListCompliance(options: ListOptions): Promise<ListResult<ComplianceRecord>>;
  adminListAuditLogs(options: AdminListOptions): Promise<ListResult<AuditLog>>;
  adminGetPlatformSettings(): Promise<PlatformSettings>;
  adminUpdatePlatformSettings(
    patch: Partial<Pick<PlatformSettings, "commissionRateBps" | "defaultCurrency" | "payoutsEnabled">>,
  ): Promise<PlatformSettings>;
  adminCreateRefund(input: {
    paymentId: string;
    ownerId: string;
    amountMinor: number;
    currency: string;
    reason: string | null;
    actorId: string | null;
    providerRefundId?: string | null;
    providerRefundReference?: string | null;
    status?: string;
  }): Promise<string>;
  adminUpdateRefund(
    id: string,
    patch: {
      providerRefundId?: string | null;
      providerRefundReference?: string | null;
      status?: string;
    },
  ): Promise<void>;
  /**
   * Sum of refund amounts for a payment in the given states
   * (default: pending + succeeded, for the cumulative refund cap).
   */
  sumRefundsForPayment(paymentId: string, statuses?: string[]): Promise<number>;

  /** Refund rows for a payment in the given states, oldest first. */
  listRefundsForPayment(
    paymentId: string,
    statuses?: string[],
  ): Promise<StoredRefund[]>;
}
