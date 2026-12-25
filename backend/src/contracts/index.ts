/**
 * Wire contracts shared by the SHONAX backend and both frontends.
 *
 * These are transport types only. They contain no server secrets and never
 * grant access on their own. All amounts are integer minor currency units.
 */

export type ApiSuccess<T> = {
  data: T;
  meta: {
    requestId: string;
    pagination?: Pagination;
  };
};

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId: string;
};

export type Pagination = {
  limit: number;
  offset: number;
  total: number;
};

export type RevenueRange = "daily" | "weekly" | "monthly";

export type RevenuePoint = {
  periodStart: string;
  amountMinor: number;
};

export type RevenueSeries = Record<RevenueRange, RevenuePoint[]>;

export type PaymentStatus =
  | "pending"
  | "processing"
  | "requires_action"
  | "successful"
  | "failed"
  | "cancelled"
  | "refunded"
  | "partially_refunded"
  | "disputed";

/** Every status the backend can store, for filters and report selection. */
export const PAYMENT_STATUSES = [
  "pending",
  "processing",
  "requires_action",
  "successful",
  "failed",
  "cancelled",
  "refunded",
  "partially_refunded",
  "disputed",
] as const;

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Pending",
  processing: "Processing",
  requires_action: "Requires action",
  successful: "Successful",
  failed: "Failed",
  cancelled: "Cancelled",
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
  disputed: "Disputed",
};

export type Transaction = {
  id: string;
  reference: string;
  customerName: string;
  description: string;
  /** Merchant requested amount (never the customer's fee-inclusive total). */
  amountMinor: number;
  /**
   * Amount actually allocated to the merchant after the platform commission,
   * for collected payments. Null when nothing has been allocated yet.
   */
  merchantAmountMinor?: number | null;
  currency: string;
  createdAt: string;
  status: PaymentStatus;
};

export type DashboardSummary = {
  currency: string;
  revenueMinor: number;
  successfulCount: number;
  pendingCount: number;
  failedCount: number;
  activeLinkCount: number;
  /**
   * Workspace-wide counts. Present on the full dashboard response so the
   * dashboard needs one request instead of four; omitted where not needed.
   */
  paymentLinkCount?: number;
  customerCount?: number;
  transactionCount?: number;
};

export type DashboardOverview = {
  summary: DashboardSummary;
  series: RevenueSeries;
  transactions: Transaction[];
  /**
   * Per-currency payout totals, included so the Overview page needs one API
   * request instead of a separate payout-summary round trip. Null means the
   * payout aggregate is unavailable, never zero.
   */
  payouts?: PayoutStatusTotal[] | null;
};

export type AccountProfile = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  accountType: "individual" | "business";
  businessName: string | null;
  createdAt: string;
  updatedAt: string;
};

export type NotificationPreferences = {
  successfulPayments: boolean;
  failedPayments: boolean;
  pendingPayments: boolean;
  paymentLinkActivity: boolean;
  accountUpdates: boolean;
  securityAlerts: boolean;
  payoutAccount: boolean;
  email: boolean;
  inApp: boolean;
};

export const THEME_PREFERENCES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const DATE_FORMATS = [
  "system",
  "DD/MM/YYYY",
  "MM/DD/YYYY",
  "YYYY-MM-DD",
] as const;
export type DateFormatPreference = (typeof DATE_FORMATS)[number];

export const CURRENCY_DISPLAY_PREFERENCES = ["symbol", "code"] as const;
export type CurrencyDisplayPreference =
  (typeof CURRENCY_DISPLAY_PREFERENCES)[number];

/**
 * Languages with a translated interface. Only English is translated today;
 * the list exists so additional locales can be added without a schema change.
 */
export const SUPPORTED_LANGUAGES = ["en"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export type AccountSettings = {
  payoutCurrency: string;
  timezone: string;
  theme: ThemePreference;
  language: SupportedLanguage;
  country: string;
  dateFormat: DateFormatPreference;
  currencyDisplay: CurrencyDisplayPreference;
  notificationsEnabled: boolean;
  notificationPreferences: NotificationPreferences;
  updatedAt: string | null;
};

export const NOTIFICATION_CATEGORIES = [
  "payment_successful",
  "payment_failed",
  "payment_pending",
  "payment_link_activity",
  "security_alert",
  "account_update",
  "payout_account",
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export type NotificationRecord = {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  metadata: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
};

export type NotificationList = {
  items: NotificationRecord[];
  total: number;
  unreadCount: number;
};

/** Administrator-facing notification (settlements, platform events). */
export type AdminNotification = {
  id: string;
  category: string;
  title: string;
  body: string;
  metadata: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
};

export type AdminNotificationList = {
  items: AdminNotification[];
  total: number;
  unreadCount: number;
};

export type NotificationDeliveryStatus =
  | "queued"
  | "sending"
  | "delivered"
  | "failed"
  | "skipped"
  | "not_configured";

export type NotificationDeliveryRecord = {
  id: string;
  notificationId: string;
  ownerId: string;
  channel: "email";
  recipient: string;
  subject: string;
  body: string;
  status: NotificationDeliveryStatus;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  nextAttemptAt: string;
  providerMessageId: string | null;
  /** Where the email's call to action points, when not the notification centre. */
  actionUrl: string | null;
  actionLabel: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MfaFactorSummary = {
  id: string;
  type: string;
  status: string;
  friendlyName: string | null;
  createdAt: string;
};

export type MfaStatus = {
  enabled: boolean;
  aal: string;
  factors: MfaFactorSummary[];
  recoveryCodesRemaining: number;
};

export type MfaRecoveryCodesResponse = {
  codes: string[];
  remaining: number;
};

export type MfaRecoveryResponse = {
  recovered: boolean;
  factorsDeleted: number;
};

export type PayoutAccount = {
  id: string;
  bankName: string;
  /** Masked value only; raw bank account numbers are never returned. */
  accountNumber: string;
  verifiedAccountName: string | null;
  subaccountCode: string | null;
  /** True once a settlement account is ready to receive payouts. */
  settlementReady: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

/**
 * Customer-facing payout account view. Internal settlement identifiers are
 * never included; customers only see whether their settlement account is
 * ready, plus their own bank details.
 */
export type CustomerPayoutAccount = Omit<PayoutAccount, "subaccountCode">;

export type PayoutAccountResponse = {
  hasAccount: boolean;
  payout: CustomerPayoutAccount | null;
  /** True when the settlement account already existed and was not changed. */
  alreadyConnected?: boolean;
  /** True when the submitted details matched the stored account exactly. */
  unchanged?: boolean;
  /** True only when the provider confirmed and stored a bank change. */
  updated?: boolean;
};

/** A settlement bank supported by the payment provider. */
export type SettlementBank = {
  code: string;
  name: string;
};

export type PayoutBanksResponse = {
  banks: SettlementBank[];
  /** Present when the provider bank list could not be loaded. */
  message?: string;
};

export type PaymentLinkStatus = "active" | "disabled" | "expired";

export const PAYMENT_LINK_FIELD_TYPES = [
  "text",
  "textarea",
  "email",
  "tel",
  "number",
  "date",
  "select",
  "radio",
  "checkbox",
  "file",
] as const;

export type PaymentLinkFieldType = (typeof PAYMENT_LINK_FIELD_TYPES)[number];

/** MIME types SHONAX accepts for custom checkout document uploads (PDF only). */
export const CHECKOUT_UPLOAD_MIME_TYPES = ["application/pdf"] as const;

export type CheckoutUploadMimeType = (typeof CHECKOUT_UPLOAD_MIME_TYPES)[number];

export type PaymentLinkField = {
  id: string;
  label: string;
  type: PaymentLinkFieldType;
  required: boolean;
  /** Optional helper text shown under the field at checkout. */
  description?: string;
  /** Placeholder for text-like fields. */
  placeholder?: string;
  /** Choices for select, radio and checkbox fields. */
  options?: string[];
  /** Allowed MIME types for file fields. */
  allowedFileTypes?: CheckoutUploadMimeType[];
  /** Maximum upload size in megabytes for file fields. */
  maxFileSizeMb?: number;
  /** Optional text validation limits. */
  minLength?: number;
  maxLength?: number;
  /** Optional numeric validation limits. */
  min?: number;
  max?: number;
};

export type PaymentLink = {
  id: string;
  code: string;
  /**
   * Human-readable public slug used for `/p/<slug>` share URLs. Null on links
   * created before branded URLs existed; their `/pay/<code>` URL still works.
   */
  slug?: string | null;
  title: string;
  description: string | null;
  amountMinor: number;
  currency: string;
  status: PaymentLinkStatus;
  customFields: PaymentLinkField[];
  collectName: boolean;
  collectEmail: boolean;
  collectPhone: boolean;
  expiresAt: string | null;
  formVersion: number;
  createdAt: string;
  updatedAt: string;
};

export type PublicPaymentLink = {
  code: string;
  /** Branded public slug, when this link has one. */
  slug?: string | null;
  title: string;
  description: string | null;
  amountMinor: number;
  currency: string;
  status: PaymentLinkStatus;
  customFields: PaymentLinkField[];
  collectName: boolean;
  collectEmail: boolean;
  collectPhone: boolean;
  expiresAt: string | null;
  businessName: string;
  checkoutAvailable: boolean;
  /** False for historical links priced in a currency SHONAX no longer accepts. */
  currencySupported: boolean;
  providerConfigured: boolean;
  /**
   * Whether the merchant can actually receive this payment (for Paystack:
   * a payout account with a subaccount is connected). False means checkout
   * would fail closed at initialization, so the form must not be offered.
   */
  payoutReady: boolean;
};

export type CheckoutUploadAuthorization = {
  uploadId: string;
  bucket: string;
  path: string;
  token: string;
  uploadUrl: string;
  expiresAt: string;
};

export type CheckoutUploadSummary = {
  id: string;
  fieldId: string;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
};

export type CheckoutSubmissionAnswer = {
  fieldId: string;
  label: string;
  type: PaymentLinkFieldType;
  value: string | string[] | null;
};

export type CheckoutSubmission = {
  id: string;
  paymentLinkId: string;
  paymentId: string | null;
  paymentReference: string | null;
  paymentStatus: PaymentStatus | null;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  amountMinor: number | null;
  currency: string | null;
  formVersion: number;
  answers: CheckoutSubmissionAnswer[];
  files: CheckoutUploadSummary[];
  createdAt: string;
};

export type CurrencyTotal = {
  currency: string;
  amountMinor: number;
  count: number;
};

/**
 * Per-currency payment-link totals.
 *
 * `grossCollectedMinor` is the sum of payments that were actually collected
 * (statuses successful, partially_refunded and refunded).
 * `refundedMinor` is the sum of succeeded refunds for those payments.
 * `netCollectedMinor` is the remaining collected amount after refunds:
 * a fully refunded payment contributes zero.
 *
 * Currencies are always reported separately and never added together.
 * Counts are payment counts, independent from monetary totals.
 */
export type PaymentLinkCurrencySummary = {
  currency: string;
  grossCollectedMinor: number;
  refundedMinor: number;
  netCollectedMinor: number;
  successfulCount: number;
  partiallyRefundedCount: number;
  refundedCount: number;
  pendingCount: number;
  failedCount: number;
  disputedCount: number;
};

export type PaymentLinkStats = {
  paymentLinkId: string;
  successfulPayments: number;
  pendingPayments: number;
  failedPayments: number;
  collected: CurrencyTotal[];
  lastPaymentAt: string | null;
};

export type PaymentLinkWithStats = PaymentLink & {
  stats: PaymentLinkStats;
};

/**
 * Merchant-wide totals for the Payment Links overview.
 *
 * Counts are payment counts and `collected` holds net monetary totals per
 * currency; the two are never mixed.
 */
export type PaymentLinkSummary = {
  totalLinks: number;
  successfulPayments: number;
  partiallyRefundedPayments: number;
  refundedPayments: number;
  pendingPayments: number;
  failedPayments: number;
  disputedPayments: number;
  collected: PaymentLinkCurrencySummary[];
};

export const PAYMENT_REPORT_FORMATS = ["pdf", "xlsx"] as const;
export type PaymentReportFormat = (typeof PAYMENT_REPORT_FORMATS)[number];

/**
 * Transaction columns the merchant can include in a per-link report.
 * Customer fields are separate and identified as `customer.*` or `custom.*`.
 */
export const PAYMENT_REPORT_TRANSACTION_COLUMNS = [
  { id: "reference", label: "Payment reference" },
  { id: "status", label: "Payment status" },
  { id: "amount", label: "Amount paid" },
  { id: "currency", label: "Currency" },
  { id: "refundedAmount", label: "Refunded amount" },
  { id: "netAmount", label: "Net amount" },
  // Per-link reports only. Merchant-wide reports intentionally omit it.
  { id: "commission", label: "SHONAX commission" },
  { id: "createdAt", label: "Payment date" },
  { id: "verifiedAt", label: "Verified date" },
  { id: "paymentMethod", label: "Payment method" },
] as const;

export type PaymentReportTransactionColumnId =
  (typeof PAYMENT_REPORT_TRANSACTION_COLUMNS)[number]["id"];

/** Standard customer fields that may be collected by a payment link. */
export const PAYMENT_REPORT_STANDARD_FIELDS = [
  { id: "customer.name", label: "Full Name" },
  { id: "customer.email", label: "Email Address" },
  { id: "customer.phone", label: "Phone Number" },
] as const;

export type PaymentReportRequest = {
  format: PaymentReportFormat;
  statuses: PaymentStatus[];
  /** `customer.name`, `customer.email`, `customer.phone` or `custom.<fieldId>`. */
  customerFields: string[];
  transactionColumns: string[];
};

export type LinkPayment = {
  id: string;
  reference: string;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  amountMinor: number;
  currency: string;
  baseAmountMinor: number | null;
  baseCurrency: string | null;
  status: PaymentStatus;
  paymentMethod: string | null;
  customFields: Record<string, string>;
  createdAt: string;
  verifiedAt: string | null;
};

export type PaymentLinkAuditEntry = {
  id: string;
  action: string;
  actorId: string | null;
  actorRole: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

/**
 * Everything the payment-link details page needs in one authenticated
 * request. The API verifies ownership once and runs the reads in parallel.
 */
export type PaymentLinkOverview = {
  link: PaymentLink;
  stats: PaymentLinkStats;
  payments: LinkPayment[];
  paymentsTotal: number;
  audit: PaymentLinkAuditEntry[];
  submissions: CheckoutSubmission[];
};

export type SupportedCurrency = {
  code: string;
  name: string;
  symbol: string;
  minorUnit: number;
  checkoutEnabled: boolean;
  minimumMinor: number | null;
};

export type ExchangeRateSnapshot = {
  baseCurrency: string;
  rates: Record<string, number>;
  source: string;
  sourceTimestamp: string;
  fetchedAt: string;
  nextUpdateAt: string | null;
  stale: boolean;
  staleAfterMinutes: number;
};

export type CurrencyCatalog = ExchangeRateSnapshot & {
  currencies: SupportedCurrency[];
  defaultCurrency: string;
  quoteTtlSeconds: number;
  markupBps: number;
  note: string;
};

export type FxQuote = {
  /**
   * Estimated Paystack processing fee the customer will pay on top at
   * checkout, when the account passes fees to customers. Display only: the
   * amount SHONAX initializes is always convertedAmountMinor.
   */
  estimatedProcessingFeeMinor?: number | null;
  /** convertedAmountMinor + estimatedProcessingFeeMinor (display only). */
  estimatedTotalMinor?: number | null;
  id: string;
  paymentLinkId: string;
  baseCurrency: string;
  baseAmountMinor: number;
  currency: string;
  rate: number;
  markupBps: number;
  convertedAmountMinor: number;
  source: string;
  sourceTimestamp: string;
  createdAt: string;
  expiresAt: string;
  minimumMinor: number | null;
};

export type PublicPaymentStatus = {
  reference: string;
  status: PaymentStatus;
  /** Fee-inclusive total the customer actually paid, when known. */
  chargedAmountMinor?: number | null;
  /** Actual provider processing fee, when known. */
  processingFeeMinor?: number | null;
  paymentLinkCode: string | null;
  /** Branded slug for the return-to-link action, when available. */
  paymentLinkSlug?: string | null;
  paymentLinkTitle: string | null;
  businessName?: string | null;
  /** Merchant requested amount; excludes any provider processing fee. */
  amountMinor: number;
  currency: string;
  baseAmountMinor: number | null;
  baseCurrency: string | null;
  paymentMethod: string | null;
  createdAt: string;
  verifiedAt: string | null;
};

export type Customer = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  paymentCount: number;
  totalPaidMinor: number;
  currency: string;
  createdAt: string;
};

export type PayoutStatus =
  | "pending"
  | "processing"
  | "paid"
  | "failed"
  | "cancelled";

export type Payout = {
  id: string;
  reference: string;
  amountMinor: number;
  currency: string;
  status: PayoutStatus;
  periodStart: string | null;
  periodEnd: string | null;
  createdAt: string;
  updatedAt: string;
  /** Settlement provider that executed the payout, when recorded. */
  provider?: string | null;
  /** Provider payout/settlement reference, when recorded. */
  providerPayoutId?: string | null;
  /**
   * Authoritative settlement reference recorded when the provider confirmed
   * the merchant share was settled. Null until that confirmation exists.
   */
  settlementReference?: string | null;
  /** When the provider settled the merchant share, ISO timestamp. */
  settledAt?: string | null;
  /**
   * Destination snapshot captured when this payout row was created. Later
   * bank-account changes never rewrite these values; they are null on rows
   * created before snapshots existed.
   */
  destinationBankName?: string | null;
  destinationAccountNumber?: string | null;
  destinationAccountName?: string | null;
  /**
   * Sum of applied merchant ledger adjustments for the payment behind this
   * settlement (negative after a refund/chargeback). The stored payout amount
   * is never rewritten; the effective balance is amountMinor + this.
   */
  adjustmentsMinor?: number;
};

/** Per-currency, per-status payout totals for one merchant. */
export type PayoutStatusTotal = {
  currency: string;
  status: PayoutStatus;
  amountMinor: number;
  count: number;
  lastPayoutAt: string | null;
};

/** Merchant payout row with the destination bank account (masked). */
export type MerchantPayout = Payout & {
  bankName: string | null;
  bankAccountNumber: string | null;
  accountName: string | null;
  /** False when the destination was never recorded for this historical row. */
  destinationRecorded: boolean;
};

/** Aggregate payout totals for the admin summary cards. */
export type AdminPayoutStatusSummary = {
  status: PayoutStatus;
  amountMinor: number;
  count: number;
};

export type ReportSummary = {
  currency: string;
  from: string;
  to: string;
  grossMinor: number;
  /** Internal reconciliation figure; never returned to merchants. */
  commissionMinor: number;
  netMinor: number;
  successfulCount: number;
  refundedMinor: number;
};

/**
 * Merchant-facing report summary. SHONAX's private commission is removed at
 * the API boundary while the internal ReportSummary keeps it for settlement
 * and reconciliation.
 */
export type MerchantReportSummary = Omit<ReportSummary, "commissionMinor">;

export type CheckoutInitialization = {
  paymentId: string;
  submissionId: string | null;
  reference: string;
  status: PaymentStatus;
  provider: string;
  checkoutUrl: string | null;
  providerConfigured: boolean;
  amountMinor: number;
  currency: string;
  baseAmountMinor: number;
  baseCurrency: string;
  fxQuoteId: string;
  rate: number;
  rateSource: string;
  rateTimestamp: string;
  message: string;
};

export type ProviderEvent = {
  id: string;
  provider: string;
  eventType: string;
  providerEventId: string;
  signatureVerified: boolean;
  processedAt: string | null;
  processingError: string | null;
  receivedAt: string;
};

export type Commission = {
  id: string;
  paymentId: string;
  ownerId: string;
  rateBps: number;
  amountMinor: number;
  currency: string;
  status: string;
  createdAt: string;
};

export type Refund = {
  id: string;
  paymentId: string;
  ownerId: string;
  amountMinor: number;
  currency: string;
  status: string;
  reason: string | null;
  providerRefundId: string | null;
  createdAt: string;
};

export type Dispute = {
  id: string;
  paymentId: string;
  ownerId: string;
  status: string;
  reason: string | null;
  amountMinor: number;
  currency: string;
  openedAt: string;
  resolvedAt: string | null;
};

export type ComplianceRecord = {
  id: string;
  ownerId: string | null;
  recordType: string;
  status: string;
  reference: string | null;
  notes: string | null;
  createdAt: string;
};

export type AuditLog = {
  id: string;
  actorId: string | null;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type AdminUser = {
  id: string;
  email: string;
  fullName: string;
  accountType: string;
  businessName: string | null;
  role: string;
  createdAt: string;
};

export type AdminOverview = {
  users: number;
  activePaymentLinks: number;
  successfulPayments: number;
  grossVolumeMinor: number;
  currency: string;
  pendingPayouts: number;
  openDisputes: number;
  databaseConnected: boolean;
  provider: {
    name: string;
    configured: boolean;
  };
};

/** Admin session identity returned by the trusted backend. */
export type AdminSession = {
  userId: string;
  email: string;
  role: string;
};

/** Owner identity attached to cross-merchant admin records. */
export type AdminOwnerInfo = {
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
};

/**
 * Per-currency collection totals for a merchant or payment link.
 * Currencies are always reported separately and never added together.
 */
export type AdminCurrencyCollection = {
  currency: string;
  grossMinor: number;
  refundedMinor: number;
  netMinor: number;
};

/**
 * Platform financial totals for one operating currency.
 *
 * `available` is false when the admin aggregate migration has not been
 * applied to the database yet; amounts are then zero and must not be
 * presented as real totals.
 */
export type AdminFinancialSummary = {
  available: boolean;
  currency: string;
  merchantsTotal: number;
  paymentLinksTotal: number;
  merchantGrossMinor: number;
  merchantRefundedMinor: number;
  merchantNetMinor: number;
  commissionAccruedMinor: number;
  commissionSettledMinor: number;
  commissionWaivedMinor: number;
  settlementsPendingMinor: number;
  settlementsPendingCount: number;
  settlementsPaidMinor: number;
  settlementsPaidCount: number;
  refundsSucceededMinor: number;
  disputesOpenMinor: number;
  disputesOpenCount: number;
};

export type AdminMerchantTotals = {
  ownerId: string;
  linksCount: number;
  successfulPayments: number;
  pendingPayments: number;
  failedPayments: number;
  refundedPayments: number;
  disputedPayments: number;
  collections: AdminCurrencyCollection[];
  lastPaymentAt: string | null;
};

export type AdminMerchant = AdminUser & {
  totals: AdminMerchantTotals | null;
};

export type AdminMerchantDetail = {
  merchant: AdminMerchant;
  recentPaymentLinks: PaymentLink[];
  recentTransactions: Transaction[];
  recentPayouts: Payout[];
  recentActivity: AuditLog[];
};

export type AdminPaymentLinkStats = {
  successfulPayments: number;
  pendingPayments: number;
  failedPayments: number;
  refundedPayments: number;
  collections: AdminCurrencyCollection[];
  lastPaymentAt: string | null;
};

export type AdminPaymentLink = PaymentLink &
  AdminOwnerInfo & {
    stats: AdminPaymentLinkStats | null;
  };

export type AdminTransaction = Transaction &
  AdminOwnerInfo & {
    /** SHONAX commission accrued for this payment, null when unknown. */
    commissionMinor: number | null;
  };

export type AdminPayout = Payout &
  AdminOwnerInfo & {
    bankName: string | null;
    bankAccountNumber: string | null;
    accountName: string | null;
    /** False when the destination was never recorded for this historical row. */
    destinationRecorded: boolean;
  };

export type AdminCommission = Commission & AdminOwnerInfo;

export type AdminRefund = Refund & AdminOwnerInfo;

export type AdminDispute = Dispute & AdminOwnerInfo;

export type AdminAuditLog = AuditLog & {
  actorName: string | null;
  actorEmail: string | null;
};

export type PlatformSettings = {
  commissionRateBps: number;
  defaultCurrency: string;
  payoutsEnabled: boolean;
  updatedAt: string | null;
};
