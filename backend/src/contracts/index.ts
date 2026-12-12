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

export type Transaction = {
  id: string;
  reference: string;
  customerName: string;
  description: string;
  amountMinor: number;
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
};

export type DashboardOverview = {
  summary: DashboardSummary;
  series: RevenueSeries;
  transactions: Transaction[];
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

export type AccountSettings = {
  payoutCurrency: string;
  timezone: string;
  notificationsEnabled: boolean;
  updatedAt: string | null;
};

export type PaymentLinkStatus = "active" | "disabled" | "expired";

export type PaymentLinkField = {
  id: string;
  label: string;
  type: "text" | "email" | "tel";
  required: boolean;
};

export type PaymentLink = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  amountMinor: number;
  currency: string;
  status: PaymentLinkStatus;
  customFields: PaymentLinkField[];
  collectName: boolean;
  collectEmail: boolean;
  collectPhone: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PublicPaymentLink = {
  code: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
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
  providerConfigured: boolean;
};

export type CurrencyTotal = {
  currency: string;
  amountMinor: number;
  count: number;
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

export type SupportedCurrency = {
  code: string;
  name: string;
  symbol: string;
  minorUnit: number;
  paystackEnabled: boolean;
  paystackMinimumMinor: number | null;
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
  paystackMinimumMinor: number | null;
};

export type PublicPaymentStatus = {
  reference: string;
  status: PaymentStatus;
  paymentLinkCode: string | null;
  paymentLinkTitle: string | null;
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
};

export type ReportSummary = {
  currency: string;
  from: string;
  to: string;
  grossMinor: number;
  commissionMinor: number;
  netMinor: number;
  successfulCount: number;
  refundedMinor: number;
};

export type CheckoutInitialization = {
  paymentId: string;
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

export type PlatformSettings = {
  commissionRateBps: number;
  defaultCurrency: string;
  payoutsEnabled: boolean;
  updatedAt: string | null;
};
