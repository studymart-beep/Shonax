import type {
  AccountProfile,
  AccountSettings,
  AdminOverview,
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

export type ListResult<T> = {
  items: T[];
  total: number;
};

export type PaymentLinkInput = {
  code: string;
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
  createdAt: string;
  verifiedAt: string | null;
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
  getTransaction(ownerId: string, id: string): Promise<Transaction | null>;

  listCustomers(ownerId: string, options: ListOptions): Promise<ListResult<Customer>>;
  listPayouts(ownerId: string, options: ListOptions): Promise<ListResult<Payout>>;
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
  }): Promise<void>;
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

  recordProviderEvent(input: ProviderEventInput): Promise<ProviderEventRecord>;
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
  adminListUsers(options: ListOptions): Promise<ListResult<AdminUser>>;
  adminUpdateUser(
    userId: string,
    patch: { fullName?: string; businessName?: string | null; accountType?: "individual" | "business" },
  ): Promise<void>;
  adminListTransactions(options: ListOptions): Promise<ListResult<Transaction & { ownerId: string }>>;
  adminListProviderEvents(options: ListOptions): Promise<ListResult<ProviderEvent>>;
  adminListCommissions(options: ListOptions): Promise<ListResult<Commission>>;
  adminListPayouts(options: ListOptions): Promise<ListResult<Payout & { ownerId: string }>>;
  adminListRefunds(options: ListOptions): Promise<ListResult<Refund>>;
  adminListDisputes(options: ListOptions): Promise<ListResult<Dispute>>;
  adminUpdateDispute(id: string, status: string): Promise<void>;
  adminListCompliance(options: ListOptions): Promise<ListResult<ComplianceRecord>>;
  adminListAuditLogs(options: ListOptions): Promise<ListResult<AuditLog>>;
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
    actorId: string;
    providerRefundId?: string | null;
    status?: string;
  }): Promise<string>;
  adminUpdateRefund(
    id: string,
    patch: { providerRefundId?: string | null; status?: string },
  ): Promise<void>;
  /**
   * Sum of refund amounts for a payment in the given states
   * (default: pending + succeeded, for the cumulative refund cap).
   */
  sumRefundsForPayment(paymentId: string, statuses?: string[]): Promise<number>;
}
