import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Role } from "../../auth/roles.js";
import type {
  AccountProfile,
  AccountSettings,
  AdminCurrencyCollection,
  AdminFinancialSummary,
  AdminMerchantTotals,
  AdminNotification,
  AdminOverview,
  AdminPaymentLinkStats,
  AdminPayoutStatusSummary,
  AdminUser,
  AuditLog,
  CheckoutSubmission,
  CheckoutSubmissionAnswer,
  CheckoutUploadSummary,
  Commission,
  ComplianceRecord,
  Customer,
  DashboardOverview,
  DashboardSummary,
  Dispute,
  LinkPayment,
  NotificationCategory,
  NotificationDeliveryRecord,
  NotificationDeliveryStatus,
  NotificationList,
  NotificationRecord,
  PaymentLink,
  PaymentLinkAuditEntry,
  PaymentLinkField,
  PaymentLinkFieldType,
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
import type { AppConfig } from "../config.js";
import { ApiError } from "../errors.js";
import type { Logger } from "../logger.js";
import { mapPaymentLinkSummaryRows } from "./payment-link-summary.js";
import {
  nextAvailableSlug,
  slugifyPaymentLinkTitle,
} from "./payment-link-slug.js";
import { sanitizePostgrestSearch } from "./postgrest-search.js";
import { verifiedAtForStatus } from "./payment-verification.js";
import type { PaymentLinkSummaryRpcRow } from "./payment-link-summary.js";
import {
  mapPaymentLinkStatsRows,
  mapPaymentRowsToStats,
  type PaymentLinkStatsRpcRow,
  type PaymentRowForStats,
} from "./payment-link-stats.js";
import type {
  AuditInput,
  AdminListOptions,
  CheckoutSubmissionInput,
  CheckoutSubmissionSnapshot,
  CheckoutUploadRecord,
  CreateAdminNotificationInput,
  CreateCheckoutUploadInput,
  CreateFxQuoteInput,
  CreateNotificationInput,
  CreateNotificationResult,
  CreatePaymentInput,
  CustomerInput,
  DataStore,
  ExchangeRateSnapshotInput,
  FxQuoteRecord,
  ListOptions,
  ListResult,
  MarkPayoutSettledInput,
  MarkPayoutSettledResult,
  NotificationDeliveryInput,
  NotificationDeliveryUpdate,
  PaymentLinkInput,
  PaymentLinkUpdate,
  PaymentLinkExportPayment,
  PendingPayoutRecord,
  ProviderEventInput,
  ProviderEventRecord,
  PublicPaymentLinkRecord,
  RecoveryCodeRecord,
  ReportRange,
  DisputeRecord,
  FinancialAdjustment,
  FinancialAdjustmentInput,
  StoredExchangeRateSnapshot,
  StoredPayment,
  StoredRefund,
} from "./types.js";

type Row = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nullableText(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function number(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function iso(value: unknown): string {
  return typeof value === "string" ? value : new Date(0).toISOString();
}

const DEFAULT_NOTIFICATION_PREFERENCES: AccountSettings["notificationPreferences"] = {
  successfulPayments: true,
  failedPayments: true,
  pendingPayments: true,
  paymentLinkActivity: true,
  accountUpdates: true,
  securityAlerts: true,
  payoutAccount: true,
  email: true,
  inApp: true,
};

const ACCOUNT_SETTINGS_COLUMNS = [
  "payout_currency",
  "timezone",
  "theme",
  "language",
  "country",
  "date_format",
  "currency_display",
  "notifications_enabled",
  "notify_successful_payments",
  "notify_failed_payments",
  "notify_pending_payments",
  "notify_payment_link_activity",
  "notify_account_updates",
  "notify_security_alerts",
  "notify_payout_account",
  "notify_email",
  "notify_in_app",
  "updated_at",
].join(", ");

function notificationPreferences(
  row: Row | null | undefined,
): AccountSettings["notificationPreferences"] {
  const source = row ?? {};
  const value = (key: string) =>
    source[key] === undefined ? true : Boolean(source[key]);

  return {
    successfulPayments: value("notify_successful_payments"),
    failedPayments: value("notify_failed_payments"),
    pendingPayments: value("notify_pending_payments"),
    paymentLinkActivity: value("notify_payment_link_activity"),
    accountUpdates: value("notify_account_updates"),
    securityAlerts: value("notify_security_alerts"),
    payoutAccount: value("notify_payout_account"),
    email: value("notify_email"),
    inApp: value("notify_in_app"),
  };
}

const DEFAULT_ACCOUNT_SETTINGS: AccountSettings = {
  payoutCurrency: "NGN",
  timezone: "UTC",
  theme: "light",
  language: "en",
  country: "NG",
  dateFormat: "system",
  currencyDisplay: "symbol",
  notificationsEnabled: true,
  notificationPreferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },
  updatedAt: null,
};

function mapAccountSettings(row: Row | null): AccountSettings {
  if (!row) return { ...DEFAULT_ACCOUNT_SETTINGS };

  const theme = text(row.theme);
  const dateFormat = text(row.date_format);
  const currencyDisplay = text(row.currency_display);
  const language = text(row.language);
  const country = text(row.country);

  return {
    // SHONAX is NGN-only: a stored preference from another currency era is
    // never surfaced as a selectable option.
    payoutCurrency: "NGN",
    timezone: text(row.timezone) || DEFAULT_ACCOUNT_SETTINGS.timezone,
    // System appearance is intentionally not honoured: the platform default
    // is Light Mode. An explicit Dark choice is preserved.
    theme: theme === "dark" ? "dark" : "light",
    language: (language || DEFAULT_ACCOUNT_SETTINGS.language) as AccountSettings["language"],
    country: /^[A-Z]{2}$/.test(country)
      ? country
      : DEFAULT_ACCOUNT_SETTINGS.country,
    dateFormat: ["system", "DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"].includes(dateFormat)
      ? (dateFormat as AccountSettings["dateFormat"])
      : DEFAULT_ACCOUNT_SETTINGS.dateFormat,
    currencyDisplay: currencyDisplay === "code" ? "code" : "symbol",
    notificationsEnabled:
      row.notifications_enabled === undefined
        ? true
        : Boolean(row.notifications_enabled),
    notificationPreferences: notificationPreferences(row),
    updatedAt: nullableText(row.updated_at),
  };
}

const NOTIFICATION_CATEGORY_VALUES: NotificationCategory[] = [
  "payment_successful",
  "payment_failed",
  "payment_pending",
  "payment_link_activity",
  "security_alert",
  "account_update",
  "payout_account",
];

function mapNotification(row: Row): NotificationRecord {
  const category = text(row.category);
  return {
    id: text(row.id),
    category: NOTIFICATION_CATEGORY_VALUES.includes(category as NotificationCategory)
      ? (category as NotificationCategory)
      : "account_update",
    title: text(row.title),
    body: text(row.body),
    metadata:
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as Record<string, unknown>)
        : {},
    readAt: nullableText(row.read_at),
    createdAt: iso(row.created_at),
  };
}

const DELIVERY_STATUS_VALUES: NotificationDeliveryStatus[] = [
  "queued",
  "sending",
  "delivered",
  "failed",
  "skipped",
  "not_configured",
];

function mapAdminNotification(row: Row): AdminNotification {
  return {
    id: text(row.id),
    category: text(row.category),
    title: text(row.title),
    body: text(row.body),
    metadata:
      row.metadata &&
      typeof row.metadata === "object" &&
      !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {},
    readAt: nullableText(row.read_at),
    createdAt: iso(row.created_at),
  };
}

function mapNotificationDelivery(row: Row): NotificationDeliveryRecord {
  const status = text(row.status);
  return {
    id: text(row.id),
    notificationId: text(row.notification_id),
    ownerId: text(row.owner_id),
    channel: "email",
    recipient: text(row.recipient),
    subject: text(row.subject),
    body: text(row.body),
    status: DELIVERY_STATUS_VALUES.includes(status as NotificationDeliveryStatus)
      ? (status as NotificationDeliveryStatus)
      : "queued",
    attempts: number(row.attempts),
    maxAttempts: number(row.max_attempts) || 5,
    lastError: nullableText(row.last_error),
    nextAttemptAt: iso(row.next_attempt_at),
    providerMessageId: nullableText(row.provider_message_id),
    actionUrl: nullableText(row.action_url),
    actionLabel: nullableText(row.action_label),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapPaymentStatus(value: unknown): PaymentStatus {  const status = text(value);
  const allowed: PaymentStatus[] = [
    "pending",
    "processing",
    "requires_action",
    "successful",
    "failed",
    "cancelled",
    "refunded",
    "partially_refunded",
    "disputed",
  ];
  return allowed.includes(status as PaymentStatus)
    ? (status as PaymentStatus)
    : "pending";
}

/**
 * True when PostgREST reports that an RPC does not exist yet, which happens
 * when a new SQL migration has not been applied to the database.
 */
function isMissingRpc(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST202" ||
    /could not find the function/i.test(error.message ?? "")
  );
}

function mapPaymentLinkStatus(  status: unknown,
  expiresAt: string | null,
): PaymentLink["status"] {
  if (text(status) === "disabled") return "disabled";
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) return "expired";
  return "active";
}

function mapCustomFields(value: unknown): PaymentLinkField[] {
  if (!Array.isArray(value)) return [];
  const allowedTypes: PaymentLinkFieldType[] = [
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
  ];
  return value
    .filter((entry): entry is Row => Boolean(entry) && typeof entry === "object")
    .map((entry, index) => {
      const type = allowedTypes.includes(entry.type as PaymentLinkFieldType)
        ? (entry.type as PaymentLinkFieldType)
        : "text";
      const field: PaymentLinkField = {
        id:
          typeof entry.id === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(entry.id)
            ? entry.id
            : `field-${index + 1}`,
        label: text(entry.label),
        type,
        required: Boolean(entry.required),
      };
      if (typeof entry.description === "string" && entry.description.trim()) {
        field.description = entry.description.trim().slice(0, 400);
      }
      if (typeof entry.placeholder === "string" && entry.placeholder.trim()) {
        field.placeholder = entry.placeholder.trim().slice(0, 120);
      }
      if (Array.isArray(entry.options)) {
        const options = entry.options
          .filter((option): option is string => typeof option === "string")
          .map((option) => option.trim())
          .filter(Boolean)
          .slice(0, 50);
        if (options.length > 0) field.options = options;
      }
      if (Array.isArray(entry.allowedFileTypes)) {
        const allowed = entry.allowedFileTypes.filter(
          (mime): mime is NonNullable<PaymentLinkField["allowedFileTypes"]>[number] =>
            typeof mime === "string" &&
            ["application/pdf"].includes(mime),
        );
        if (allowed.length > 0) field.allowedFileTypes = allowed;
      }
      if (typeof entry.maxFileSizeMb === "number" && Number.isFinite(entry.maxFileSizeMb)) {
        field.maxFileSizeMb = Math.min(10, Math.max(1, Math.round(entry.maxFileSizeMb)));
      }
      if (typeof entry.minLength === "number" && Number.isFinite(entry.minLength)) {
        field.minLength = Math.max(0, Math.round(entry.minLength));
      }
      if (typeof entry.maxLength === "number" && Number.isFinite(entry.maxLength)) {
        field.maxLength = Math.min(4_000, Math.max(1, Math.round(entry.maxLength)));
      }
      if (typeof entry.min === "number" && Number.isFinite(entry.min)) {
        field.min = entry.min;
      }
      if (typeof entry.max === "number" && Number.isFinite(entry.max)) {
        field.max = entry.max;
      }
      return field;
    })
    .filter((field) => field.label.length > 0);
}

export class SupabaseDataStore implements DataStore {
  private readonly client: SupabaseClient;
  /** Env commission fallback used only when no platform_settings row exists. */
  private readonly commissionRateBpsFallback: number;

  constructor(
    config: AppConfig,
    private readonly logger: Logger,
  ) {
    this.commissionRateBpsFallback = config.commissionRateBps;
    if (!config.supabase.url || !config.supabase.serviceRoleKey) {
      throw new Error("SupabaseDataStore requires server credentials.");
    }

    this.client = createClient(
      config.supabase.url,
      config.supabase.serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
        global: {
          headers: { "X-Client-Info": "shonax-backend/0.1.0" },
        },
      },
    );
  }

  private fail(context: string, error: unknown): never {
    this.logger.error({ err: error, context }, "Database operation failed");
    throw ApiError.databaseUnavailable(
      "We couldn't complete that request. No changes were made. Please try again later.",
    );
  }

  async checkHealth(): Promise<boolean> {
    try {
      const { error } = await this.client
        .from("profiles")
        .select("id", { head: true, count: "exact" })
        .limit(1);
      return !error;
    } catch {
      return false;
    }
  }

  async getProfile(userId: string): Promise<AccountProfile | null> {
    const { data, error } = await this.client
      .from("profiles")
      .select(
        "id, full_name, email, phone, account_type, business_name, created_at, updated_at",
      )
      .eq("id", userId)
      .maybeSingle<Row>();

    if (error) this.fail("getProfile", error);
    return data ? mapProfile(data) : null;
  }

  async updateProfile(
    userId: string,
    patch: { fullName: string; phone: string; businessName: string | null },
  ): Promise<AccountProfile | null> {
    const { data, error } = await this.client
      .from("profiles")
      .update({
        full_name: patch.fullName,
        phone: patch.phone,
        business_name: patch.businessName,
      })
      .eq("id", userId)
      .select(
        "id, full_name, email, phone, account_type, business_name, created_at, updated_at",
      )
      .maybeSingle<Row>();

    if (error) this.fail("updateProfile", error);
    return data ? mapProfile(data) : null;
  }

  async getAccountSettings(userId: string): Promise<AccountSettings> {
    const { data, error } = await this.client
      .from("account_settings")
      .select(ACCOUNT_SETTINGS_COLUMNS)
      .eq("owner_id", userId)
      .maybeSingle<Row>();

    if (error) this.fail("getAccountSettings", error);
    return mapAccountSettings(data ?? null);
  }

  async getPayoutAccount(userId: string): Promise<{ hasAccount: boolean; payout: PayoutAccount | null }> {
    const { data, error } = await this.client
      .from("payout_accounts")
      .select("id, bank_name, account_number, verified_account_name, subaccount_code, created_at, updated_at")
      .eq("owner_id", userId)
      .maybeSingle<Row>();

    // A database failure must surface as 503 database_unavailable (via
    // fail()), never as "merchant has no payout account".
    if (error) this.fail("getPayoutAccount", error);

    if (!data) {
      return { hasAccount: false, payout: null };
    }

    return {
      hasAccount: true,
      payout: {
        id: text(data.id),
        bankName: text(data.bank_name),
        accountNumber: text(data.account_number),
        verifiedAccountName: text(data.verified_account_name),
        subaccountCode: text(data.subaccount_code),
        settlementReady: Boolean(text(data.subaccount_code)?.trim()),
        createdAt: nullableText(data.created_at),
        updatedAt: nullableText(data.updated_at),
      },
    };
  }

  async upsertPayoutAccount(
    userId: string,
    patch: { bankName: string; accountNumber: string; verifiedAccountName: string; subaccountCode?: string | null },
  ): Promise<{ hasAccount: boolean; payout: PayoutAccount }> {
    const payload: Row = {
      owner_id: userId,
      bank_name: patch.bankName,
      account_number: patch.accountNumber,
      verified_account_name: patch.verifiedAccountName,
      updated_at: new Date().toISOString(),
    };

    // Only send subaccount_code when the caller actually decided its value.
    // Omitting it keeps the stored code on conflict, so an upsert can never
    // silently disconnect an already-working merchant.
    if (patch.subaccountCode !== undefined) {
      payload.subaccount_code = patch.subaccountCode;
    }

    const { data, error } = await this.client
      .from("payout_accounts")
      .upsert(payload, { onConflict: "owner_id" })
      .select("id, bank_name, account_number, verified_account_name, subaccount_code, created_at, updated_at")
      .maybeSingle<Row>();

    if (error) this.fail("upsertPayoutAccount", error);

    const row = data ?? { id: "", bank_name: "", account_number: "", verified_account_name: "", subaccount_code: "", created_at: "", updated_at: "" } as Row;

    return {
      hasAccount: true,
      payout: {
        id: text(row.id),
        bankName: text(row.bank_name),
        accountNumber: text(row.account_number),
        verifiedAccountName: text(row.verified_account_name),
        subaccountCode: text(row.subaccount_code),
        settlementReady: Boolean(text(row.subaccount_code)?.trim()),
        createdAt: nullableText(row.created_at),
        updatedAt: nullableText(row.updated_at),
      },
    };
  }

  async confirmPayoutAccount(userId: string): Promise<void> {
    const { error } = await this.client
      .from("payout_accounts")
      .update({ confirmed_at: new Date().toISOString() })
      .eq("owner_id", userId);

    if (error) this.fail("confirmPayoutAccount", error);
  }

  async updateAccountSettings(
    userId: string,
    patch: Partial<
      Pick<
        AccountSettings,
        | "payoutCurrency"
        | "timezone"
        | "theme"
        | "language"
        | "country"
        | "dateFormat"
        | "currencyDisplay"
        | "notificationsEnabled"
      >
    > & {
      notificationPreferences?: Partial<AccountSettings["notificationPreferences"]>;
    },
  ): Promise<AccountSettings> {
    const current = await this.getAccountSettings(userId);
    const preferences = {
      ...current.notificationPreferences,
      ...(patch.notificationPreferences ?? {}),
    };

    const { data, error } = await this.client
      .from("account_settings")
      .upsert(
        {
          owner_id: userId,
          payout_currency: patch.payoutCurrency ?? current.payoutCurrency,
          timezone: patch.timezone ?? current.timezone,
          theme: patch.theme ?? current.theme,
          language: patch.language ?? current.language,
          country: patch.country ?? current.country,
          date_format: patch.dateFormat ?? current.dateFormat,
          currency_display: patch.currencyDisplay ?? current.currencyDisplay,
          notifications_enabled:
            patch.notificationsEnabled ?? current.notificationsEnabled,
          notify_successful_payments: preferences.successfulPayments,
          notify_failed_payments: preferences.failedPayments,
          notify_pending_payments: preferences.pendingPayments,
          notify_payment_link_activity: preferences.paymentLinkActivity,
          notify_account_updates: preferences.accountUpdates,
          notify_security_alerts: preferences.securityAlerts,
          notify_payout_account: preferences.payoutAccount,
          notify_email: preferences.email,
          notify_in_app: preferences.inApp,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "owner_id" },
      )
      .select(ACCOUNT_SETTINGS_COLUMNS)
      .maybeSingle<Row>();

    if (error) this.fail("updateAccountSettings", error);
    return mapAccountSettings(data ?? { ...current });
  }

  async getDashboardSummary(
    ownerId: string,
    currency: string,
  ): Promise<DashboardSummary> {
    const { data, error } = await this.client.rpc("get_owner_dashboard_summary", {
      p_owner_id: ownerId,
      p_currency: currency,
    });

    if (error) this.fail("getDashboardSummary", error);

    const raw = (data ?? {}) as Row;
    return {
      currency: text(raw.currency) || currency,
      revenueMinor: number(raw.revenueMinor ?? raw.revenue_minor),
      successfulCount: number(raw.successfulCount ?? raw.successful_count),
      pendingCount: number(raw.pendingCount ?? raw.pending_count),
      failedCount: number(raw.failedCount ?? raw.failed_count),
      activeLinkCount: number(raw.activeLinkCount ?? raw.active_link_count),
      // Undefined (not zero) when the deployed RPC predates these counts, so
      // the route can fall back to count queries instead of showing 0.
      ...(raw.paymentLinkCount === undefined && raw.payment_link_count === undefined
        ? {}
        : { paymentLinkCount: number(raw.paymentLinkCount ?? raw.payment_link_count) }),
      ...(raw.customerCount === undefined && raw.customer_count === undefined
        ? {}
        : { customerCount: number(raw.customerCount ?? raw.customer_count) }),
      ...(raw.transactionCount === undefined && raw.transaction_count === undefined
        ? {}
        : { transactionCount: number(raw.transactionCount ?? raw.transaction_count) }),
    };
  }

  async getDashboardOverview(
    ownerId: string,
    currency: string,
    range: RevenueRange,
  ): Promise<DashboardOverview> {
    // Only the range the page is showing is aggregated. Switching period is a
    // navigation, so the other two series would always be thrown away.
    const [summary, points, transactions] = await Promise.all([
      this.getDashboardSummary(ownerId, currency),
      this.revenueSeries(ownerId, currency, range),
      this.listTransactions(ownerId, { limit: 5, offset: 0 }),
    ]);

    const series: RevenueSeries = {
      daily: [],
      weekly: [],
      monthly: [],
      [range]: points,
    };

    return {
      summary,
      series,
      transactions: transactions.items,
    };
  }

  private async revenueSeries(
    ownerId: string,
    currency: string,
    range: RevenueRange,
  ) {
    const { data, error } = await this.client.rpc("get_owner_revenue_series", {
      p_owner_id: ownerId,
      p_currency: currency,
      p_range: range,
    });

    if (error) this.fail(`revenueSeries.${range}`, error);

    return ((data ?? []) as Row[]).map((row) => ({
      periodStart: iso(row.period_start ?? row.periodStart),
      amountMinor: number(row.amount_minor ?? row.amountMinor),
    }));
  }

  async listPaymentLinks(
    ownerId: string,
    options: ListOptions,
  ): Promise<ListResult<PaymentLink>> {
    let query = this.client
      .from("payment_links")
      .select(
        "id, code, slug, title, description, amount_minor, currency, status, custom_fields, collect_name, collect_email, collect_phone, expires_at, form_version, created_at, updated_at",
        { count: "exact" },
      )
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status === "inactive") {
      // Inactive = merchant-disabled links plus formerly active links whose
      // expiry has passed. Mirrors the derived `expired` status mapping.
      query = query.or(
        `status.eq.disabled,and(status.eq.active,expires_at.lte.${new Date().toISOString()})`,
      );
    } else if (options.status === "expired") {
      query = query.eq("status", "active").lte("expires_at", new Date().toISOString());
    } else if (options.status === "active") {
      query = query
        .eq("status", "active")
        .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);
    } else if (options.status) {
      query = query.eq("status", options.status);
    }
    if (options.search) {
      const search = sanitizePostgrestSearch(options.search);
      if (search) {
        query = query.or(
          `title.ilike.%${search}%,code.ilike.%${search}%,description.ilike.%${search}%`,
        );
      }
    }
    if (options.from) {
      query = query.gte("created_at", options.from);
    }
    if (options.to) {
      query = query.lte("created_at", options.to);
    }

    const { data, error, count } = await query;
    if (error) this.fail("listPaymentLinks", error);

    return {
      items: ((data ?? []) as Row[]).map(mapPaymentLink),
      total: count ?? 0,
    };
  }

  async getPaymentLinksSummary(ownerId: string): Promise<PaymentLinkSummary> {
    const links = await this.client
      .from("payment_links")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId);
    if (links.error) this.fail("getPaymentLinksSummary.links", links.error);

    // Grouping and refund math happen in Postgres (see the migration). The
    // function returns at most one row per currency, so API row limits can
    // never truncate the underlying payments.
    const { data, error } = await this.client.rpc("payment_link_summary", {
      p_owner_id: ownerId,
    });
    if (error) this.fail("getPaymentLinksSummary.payments", error);

    return mapPaymentLinkSummaryRows(
      (data ?? []) as PaymentLinkSummaryRpcRow[],
      links.count ?? 0,
    );
  }

  async getPaymentLink(ownerId: string, id: string): Promise<PaymentLink | null> {
    const { data, error } = await this.client
      .from("payment_links")
      .select(
        "id, code, slug, title, description, amount_minor, currency, status, custom_fields, collect_name, collect_email, collect_phone, expires_at, form_version, created_at, updated_at",
      )
      .eq("owner_id", ownerId)
      .eq("id", id)
      .maybeSingle<Row>();

    if (error) this.fail("getPaymentLink", error);
    return data ? mapPaymentLink(data) : null;
  }

  async createPaymentLink(
    ownerId: string,
    input: PaymentLinkInput,
  ): Promise<PaymentLink> {
    const baseSlug = slugifyPaymentLinkTitle(input.slug ?? input.title);

    // The unique index is the final guard; this read just picks a clean
    // `-2`, `-3` suffix instead of a random string in the common case.
    const { data: slugRows, error: slugError } = await this.client
      .from("payment_links")
      .select("slug")
      .ilike("slug", `${baseSlug}%`);

    if (slugError) this.fail("createPaymentLink.slugs", slugError);

    const preferredSlug = nextAvailableSlug(
      baseSlug,
      ((slugRows ?? []) as Row[])
        .map((row) => text(row.slug))
        .filter(Boolean),
    );

    for (let attempt = 0; attempt < 2; attempt += 1) {
      // A concurrent create can win the unique index; the second attempt
      // uses a short time suffix so it never retries the same value.
      const slug =
        attempt === 0
          ? preferredSlug
          : `${baseSlug.slice(0, 42)}-${Date.now().toString(36)}`;

      const { data, error } = await this.client
        .from("payment_links")
        .insert({
          owner_id: ownerId,
          code: input.code,
          slug,
          title: input.title,
          description: input.description,
          amount_minor: input.amountMinor,
          currency: input.currency,
          status: input.status,
          custom_fields: input.customFields,
          collect_name: input.collectName,
          collect_email: input.collectEmail,
          collect_phone: input.collectPhone,
          expires_at: input.expiresAt,
        })
        .select(
          "id, code, slug, title, description, amount_minor, currency, status, custom_fields, collect_name, collect_email, collect_phone, expires_at, form_version, created_at, updated_at",
        )
        .single<Row>();

      if (!error) return mapPaymentLink(data);

      if (error.code === "23505") {
        if (String(error.message).includes("slug") && attempt === 0) continue;
        throw ApiError.conflict("A payment link with this code already exists.");
      }

      this.fail("createPaymentLink", error);
    }

    throw ApiError.conflict("A public link address could not be reserved. Please try again.");
  }

  async updatePaymentLink(
    ownerId: string,
    id: string,
    patch: PaymentLinkUpdate,
  ): Promise<PaymentLink | null> {
    const update: Row = {};
    if (patch.title !== undefined) update.title = patch.title;
    if (patch.description !== undefined) update.description = patch.description;
    if (patch.amountMinor !== undefined) update.amount_minor = patch.amountMinor;
    if (patch.currency !== undefined) update.currency = patch.currency;
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.customFields !== undefined) {
      update.custom_fields = patch.customFields;
      const { data: current, error: currentError } = await this.client
        .from("payment_links")
        .select("form_version")
        .eq("owner_id", ownerId)
        .eq("id", id)
        .maybeSingle<{ form_version: number | null }>();
      if (currentError) this.fail("updatePaymentLink.formVersion", currentError);
      update.form_version = (current?.form_version ?? 1) + 1;
    }
    if (patch.collectName !== undefined) update.collect_name = patch.collectName;
    if (patch.collectEmail !== undefined) update.collect_email = patch.collectEmail;
    if (patch.collectPhone !== undefined) update.collect_phone = patch.collectPhone;
    if (patch.expiresAt !== undefined) update.expires_at = patch.expiresAt;

    if (Object.keys(update).length === 0) {
      return this.getPaymentLink(ownerId, id);
    }

    const { data, error } = await this.client
      .from("payment_links")
      .update(update)
      .eq("owner_id", ownerId)
      .eq("id", id)
      .select(
        "id, code, slug, title, description, amount_minor, currency, status, custom_fields, collect_name, collect_email, collect_phone, expires_at, form_version, created_at, updated_at",
      )
      .maybeSingle<Row>();

    if (error) this.fail("updatePaymentLink", error);
    return data ? mapPaymentLink(data) : null;
  }

  async removePaymentLink(ownerId: string, id: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("payment_links")
      .delete()
      .eq("owner_id", ownerId)
      .eq("id", id)
      .select("id")
      .maybeSingle<Row>();

    if (error) this.fail("removePaymentLink", error);
    return Boolean(data);
  }

  private async hydratePublicPaymentLink(
    data: Row,
  ): Promise<PublicPaymentLinkRecord> {
    const link = mapPaymentLink(data);
    const ownerId = text(data.owner_id);

    const { data: profile, error: profileError } = await this.client
      .from("profiles")
      .select("business_name, full_name")
      .eq("id", ownerId)
      .maybeSingle<{ business_name: string | null; full_name: string | null }>();

    if (profileError) this.fail("getPublicPaymentLink.profile", profileError);

    return {
      link,
      businessName:
        profile?.business_name?.trim() ||
        profile?.full_name?.trim() ||
        "SHONAX business",
      ownerId,
    };
  }

  async getPublicPaymentLink(code: string): Promise<PublicPaymentLinkRecord | null> {
    const { data, error } = await this.client
      .from("payment_links")
      .select(
        "id, owner_id, code, slug, title, description, amount_minor, currency, status, custom_fields, collect_name, collect_email, collect_phone, expires_at, form_version, created_at, updated_at",
      )
      .eq("code", code)
      .maybeSingle<Row>();

    if (error) this.fail("getPublicPaymentLink", error);
    if (!data) return null;

    return this.hydratePublicPaymentLink(data);
  }

  async getPublicPaymentLinkBySlug(
    slug: string,
  ): Promise<PublicPaymentLinkRecord | null> {
    const { data, error } = await this.client
      .from("payment_links")
      .select(
        "id, owner_id, code, slug, title, description, amount_minor, currency, status, custom_fields, collect_name, collect_email, collect_phone, expires_at, form_version, created_at, updated_at",
      )
      .eq("slug", slug.toLowerCase())
      .maybeSingle<Row>();

    if (error) this.fail("getPublicPaymentLinkBySlug", error);
    if (!data) return null;

    return this.hydratePublicPaymentLink(data);
  }

  async getPaymentLinkStats(
    ownerId: string,
    id: string,
  ): Promise<PaymentLinkStats | null> {
    const stats = await this.listPaymentLinkStats(ownerId, [id]);
    return stats[id] ?? null;
  }

  async listPaymentLinkStats(
    ownerId: string,
    linkIds: string[],
  ): Promise<Record<string, PaymentLinkStats>> {
    if (linkIds.length === 0) return {};

    // One grouped row per link/status/currency instead of every payment row.
    // See supabase/migrations/20261217000000_payment_link_stats.sql.
    const { data, error } = await this.client.rpc("payment_link_stats", {
      p_owner_id: ownerId,
      p_link_ids: linkIds,
    });

    if (error) {
      if (isMissingRpc(error)) {
        // Migration not applied yet: keep the previous correct (but heavier)
        // per-row aggregation instead of failing the page.
        const { data: paymentRows, error: paymentError } = await this.client
          .from("payments")
          .select("payment_link_id, status, currency, amount_minor, created_at")
          .eq("owner_id", ownerId)
          .in("payment_link_id", linkIds);

        if (paymentError) this.fail("listPaymentLinkStats", paymentError);

        return mapPaymentRowsToStats(
          linkIds,
          ((paymentRows ?? []) as Row[]).map((row) => ({
            ...row,
            status: mapPaymentStatus(row.status),
          })) as PaymentRowForStats[],
        );
      }

      this.fail("listPaymentLinkStats", error);
    }

    return mapPaymentLinkStatsRows(
      linkIds,
      ((data ?? []) as Row[]).map((row) => ({
        ...row,
        status: mapPaymentStatus(row.status),
      })) as PaymentLinkStatsRpcRow[],
    );
  }

  async listPaymentLinkPayments(
    ownerId: string,
    linkId: string,
    options: ListOptions,
  ): Promise<ListResult<LinkPayment>> {
    let query = this.client
      .from("payments")
      .select(
        "id, reference, customer_name, customer_email, customer_phone, amount_minor, currency, base_amount_minor, base_currency, status, payment_method, metadata, created_at, verified_at",
        { count: "exact" },
      )
      .eq("owner_id", ownerId)
      .eq("payment_link_id", linkId)
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status) {
      query = query.eq("status", options.status);
    } else {
      query = query.in("status", [
        "successful",
        "pending",
        "processing",
        "requires_action",
        "failed",
        "cancelled",
        "refunded",
        "partially_refunded",
        "disputed",
      ]);
    }

    if (options.search) {
      const search = sanitizePostgrestSearch(options.search);
      if (search) {
        query = query.or(
          `reference.ilike.%${search}%,customer_name.ilike.%${search}%,customer_email.ilike.%${search}%`,
        );
      }
    }

    const { data, error, count } = await query;
    if (error) this.fail("listPaymentLinkPayments", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        id: text(row.id),
        reference: text(row.reference),
        customerName: nullableText(row.customer_name),
        customerEmail: nullableText(row.customer_email),
        customerPhone: nullableText(row.customer_phone),
        amountMinor: number(row.amount_minor),
        currency: text(row.currency),
        baseAmountMinor:
          row.base_amount_minor === null || row.base_amount_minor === undefined
            ? null
            : number(row.base_amount_minor),
        baseCurrency: nullableText(row.base_currency),
        status: mapPaymentStatus(row.status),
        paymentMethod: nullableText(row.payment_method),
        customFields: mapCustomFieldResponses(row.metadata),
        createdAt: iso(row.created_at),
        verifiedAt: nullableText(row.verified_at),
      })),
      total: count ?? 0,
    };
  }

  async listPaymentLinkAudit(
    ownerId: string,
    linkId: string,
    limit: number,
  ): Promise<PaymentLinkAuditEntry[]> {
    // Ownership is enforced before reading audit rows; the audit table itself
    // has no owner column, so we only expose rows for a link the caller owns.
    const { data: link, error: linkError } = await this.client
      .from("payment_links")
      .select("id")
      .eq("id", linkId)
      .eq("owner_id", ownerId)
      .maybeSingle<{ id: string }>();
    if (linkError) this.fail("listPaymentLinkAudit.owner", linkError);
    if (!link) return [];

    const { data, error } = await this.client
      .from("audit_logs")
      .select("id, action, actor_id, actor_role, metadata, created_at")
      .eq("resource_type", "payment_link")
      .eq("resource_id", linkId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) this.fail("listPaymentLinkAudit", error);

    return ((data ?? []) as Row[]).map((row) => ({
      id: text(row.id),
      action: text(row.action),
      actorId: nullableText(row.actor_id),
      actorRole: text(row.actor_role),
      metadata:
        row.metadata && typeof row.metadata === "object"
          ? (row.metadata as Record<string, unknown>)
          : {},
      createdAt: iso(row.created_at),
    }));
  }

  async listPaymentLinkSubmissions(
    ownerId: string,
    linkId: string,
    limit: number,
  ): Promise<CheckoutSubmission[]> {
    const { data, error } = await this.client
      .from("checkout_submissions")
      .select(
        "id, payment_link_id, payment_id, customer_name, customer_email, customer_phone, amount_minor, currency, form_version, field_snapshot, answers, created_at",
      )
      .eq("owner_id", ownerId)
      .eq("payment_link_id", linkId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) this.fail("listPaymentLinkSubmissions", error);

    const rows = (data ?? []) as Row[];
    if (rows.length === 0) return [];

    const paymentIds = rows
      .map((row) => nullableText(row.payment_id))
      .filter((value): value is string => Boolean(value));
    const submissionIds = rows.map((row) => text(row.id));

    const paymentStatus = new Map<
      string,
      { reference: string; status: PaymentStatus }
    >();
    if (paymentIds.length > 0) {
      const { data: paymentRows, error: paymentError } = await this.client
        .from("payments")
        .select("id, reference, status")
        .eq("owner_id", ownerId)
        .in("id", paymentIds);
      if (paymentError) this.fail("listPaymentLinkSubmissions.payments", paymentError);
      for (const row of (paymentRows ?? []) as Row[]) {
        paymentStatus.set(text(row.id), {
          reference: text(row.reference),
          status: mapPaymentStatus(row.status),
        });
      }
    }

    const filesBySubmission = new Map<string, CheckoutUploadSummary[]>();
    const { data: fileRows, error: fileError } = await this.client
      .from("checkout_uploads")
      .select(
        "id, submission_id, field_id, original_name, content_type, size_bytes, created_at",
      )
      .eq("owner_id", ownerId)
      .eq("payment_link_id", linkId)
      .eq("status", "verified")
      .in("submission_id", submissionIds)
      .order("created_at", { ascending: true });
    if (fileError) this.fail("listPaymentLinkSubmissions.files", fileError);
    for (const row of (fileRows ?? []) as Row[]) {
      const submissionId = nullableText(row.submission_id);
      if (!submissionId) continue;
      const list = filesBySubmission.get(submissionId) ?? [];
      list.push(mapUploadSummary(row));
      filesBySubmission.set(submissionId, list);
    }

    return rows.map((row) => {
      const paymentId = nullableText(row.payment_id);
      const payment = paymentId ? paymentStatus.get(paymentId) : undefined;
      const snapshot = mapFieldSnapshot(row.field_snapshot);
      const answers = mapSubmissionAnswers(row.answers, snapshot);
      return {
        id: text(row.id),
        paymentLinkId: text(row.payment_link_id),
        paymentId,
        paymentReference: payment?.reference ?? null,
        paymentStatus: payment?.status ?? null,
        customerName: nullableText(row.customer_name),
        customerEmail: nullableText(row.customer_email),
        customerPhone: nullableText(row.customer_phone),
        amountMinor:
          row.amount_minor === null || row.amount_minor === undefined
            ? null
            : number(row.amount_minor),
        currency: nullableText(row.currency),
        formVersion: number(row.form_version) || 1,
        answers,
        files: filesBySubmission.get(text(row.id)) ?? [],
        createdAt: iso(row.created_at),
      };
    });
  }

  async listPaymentLinkExportPayments(
    ownerId: string,
    linkId: string,
    options: { statuses: PaymentStatus[]; limit: number; offset: number },
  ): Promise<ListResult<PaymentLinkExportPayment>> {
    const { data, error, count } = await this.client
      .from("payments")
      .select(
        "id, reference, status, amount_minor, net_amount_minor, commission_rate_bps, currency, base_amount_minor, base_currency, customer_name, customer_email, customer_phone, payment_method, metadata, created_at, verified_at",
        { count: "exact" },
      )
      .eq("owner_id", ownerId)
      .eq("payment_link_id", linkId)
      .in("status", options.statuses)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(options.offset, options.offset + options.limit - 1);

    if (error) this.fail("listPaymentLinkExportPayments", error);

    const rows = (data ?? []) as Row[];
    const ids = rows.map((row) => text(row.id));
    const refunded = new Map<string, number>();
    const commissioned = new Map<string, number>();
    const commissionAdjustments = new Map<string, number>();

    if (ids.length > 0) {
      const [refundQuery, commissionQuery, adjustmentQuery] = await Promise.all([
        this.client
          .from("refunds")
          .select("payment_id, amount_minor")
          .eq("owner_id", ownerId)
          .eq("status", "succeeded")
          .in("payment_id", ids),
        this.client
          .from("platform_commissions")
          .select("payment_id, amount_minor, status")
          .in("payment_id", ids),
        this.client
          .from("financial_adjustments")
          .select("payment_id, amount_minor")
          .in("payment_id", ids)
          .eq("party", "platform")
          .eq("status", "applied")
          .in("kind", [
            "refund",
            "dispute_hold",
            "dispute_loss",
            "dispute_reversal",
          ]),
      ]);

      if (refundQuery.error) {
        this.fail("listPaymentLinkExportPayments.refunds", refundQuery.error);
      }
      for (const row of (refundQuery.data ?? []) as Row[]) {
        const paymentId = text(row.payment_id);
        refunded.set(paymentId, (refunded.get(paymentId) ?? 0) + number(row.amount_minor));
      }

      if (commissionQuery.error) {
        this.fail(
          "listPaymentLinkExportPayments.commissions",
          commissionQuery.error,
        );
      }
      for (const row of (commissionQuery.data ?? []) as Row[]) {
        if (text(row.status) === "waived") continue;
        const paymentId = text(row.payment_id);
        commissioned.set(
          paymentId,
          (commissioned.get(paymentId) ?? 0) + number(row.amount_minor),
        );
      }

      if (adjustmentQuery.error) {
        this.fail(
          "listPaymentLinkExportPayments.commissionAdjustments",
          adjustmentQuery.error,
        );
      }
      for (const row of (adjustmentQuery.data ?? []) as Row[]) {
        const paymentId = text(row.payment_id);
        commissionAdjustments.set(
          paymentId,
          (commissionAdjustments.get(paymentId) ?? 0) + number(row.amount_minor),
        );
      }
    }

    return {
      items: rows.map((row) => {
        const id = text(row.id);
        const status = mapPaymentStatus(row.status);
        const amountMinor = number(row.amount_minor);
        // Prefer the accrued ledger row. For a successful payment whose row
        // is missing, derive from the same rate snapshot Paystack split with.
        const accruedCommission = commissioned.has(id)
          ? commissioned.get(id)!
          : ["successful", "partially_refunded", "refunded", "disputed"].includes(
                status,
              )
            ? Math.floor(
                ((row.net_amount_minor === null ||
                row.net_amount_minor === undefined
                  ? amountMinor
                  : number(row.net_amount_minor)) *
                  (row.commission_rate_bps === null ||
                  row.commission_rate_bps === undefined
                    ? 100
                    : number(row.commission_rate_bps))) /
                  10_000,
              )
            : 0;
        // Refund/dispute reversals are append-only adjustments; show the
        // commission actually retained, never below zero.
        const commissionMinor = Math.max(
          0,
          accruedCommission + (commissionAdjustments.get(id) ?? 0),
        );

        return {
          id,
          reference: text(row.reference),
          status,
          amountMinor,
          currency: text(row.currency),
          baseAmountMinor:
            row.base_amount_minor === null || row.base_amount_minor === undefined
              ? null
              : number(row.base_amount_minor),
          baseCurrency: nullableText(row.base_currency),
          customerName: nullableText(row.customer_name),
          customerEmail: nullableText(row.customer_email),
          customerPhone: nullableText(row.customer_phone),
          paymentMethod: nullableText(row.payment_method),
          customFields: mapCustomFieldResponses(row.metadata),
          refundedMinor: refunded.get(id) ?? 0,
          commissionMinor,
          createdAt: iso(row.created_at),
          verifiedAt: nullableText(row.verified_at),
        };
      }),
      total: count ?? 0,
    };
  }

  async listCheckoutSubmissionSnapshots(
    ownerId: string,
    linkId: string,
    paymentIds: string[],
  ): Promise<CheckoutSubmissionSnapshot[]> {
    if (paymentIds.length === 0) return [];

    const { data, error } = await this.client
      .from("checkout_submissions")
      .select(
        "id, payment_id, field_snapshot, answers, customer_name, customer_email, customer_phone, created_at",
      )
      .eq("owner_id", ownerId)
      .eq("payment_link_id", linkId)
      .in("payment_id", paymentIds)
      .order("created_at", { ascending: false });

    if (error) this.fail("listCheckoutSubmissionSnapshots", error);

    return ((data ?? []) as Row[])
      .map((row) => ({
        id: text(row.id),
        paymentId: nullableText(row.payment_id),
        fieldSnapshot: mapFieldSnapshot(row.field_snapshot),
        answers: mapRawSubmissionAnswers(row.answers),
        customerName: nullableText(row.customer_name),
        customerEmail: nullableText(row.customer_email),
        customerPhone: nullableText(row.customer_phone),
        createdAt: iso(row.created_at),
      }))
      .filter(
        (row): row is CheckoutSubmissionSnapshot => Boolean(row.paymentId),
      );
  }

  async createCheckoutSubmission(
    input: CheckoutSubmissionInput,
  ): Promise<{ id: string; created: boolean }> {
    const { data, error } = await this.client
      .from("checkout_submissions")
      .insert({
        owner_id: input.ownerId,
        payment_link_id: input.paymentLinkId,
        payment_id: input.paymentId,
        idempotency_key: input.idempotencyKey,
        form_version: input.formVersion,
        field_snapshot: input.fieldSnapshot,
        answers: input.answers,
        customer_name: input.customerName,
        customer_email: input.customerEmail,
        customer_phone: input.customerPhone,
        amount_minor: input.amountMinor,
        currency: input.currency,
      })
      .select("id")
      .single<{ id: string }>();

    if (error) {
      if (error.code === "23505" && input.idempotencyKey) {
        const { data: existing, error: findError } = await this.client
          .from("checkout_submissions")
          .select("id")
          .eq("owner_id", input.ownerId)
          .eq("idempotency_key", input.idempotencyKey)
          .maybeSingle<{ id: string }>();
        if (findError) this.fail("createCheckoutSubmission.find", findError);
        if (existing) return { id: existing.id, created: false };
      }
      this.fail("createCheckoutSubmission", error);
    }

    return { id: data.id, created: true };
  }

  async attachCheckoutSubmissionPayment(input: {
    ownerId: string;
    submissionId: string;
    paymentId: string;
  }): Promise<void> {
    const { error } = await this.client
      .from("checkout_submissions")
      .update({ payment_id: input.paymentId })
      .eq("owner_id", input.ownerId)
      .eq("id", input.submissionId);

    if (error) this.fail("attachCheckoutSubmissionPayment", error);
  }

  async createCheckoutUpload(
    input: CreateCheckoutUploadInput,
  ): Promise<CheckoutUploadRecord> {
    const { data, error } = await this.client
      .from("checkout_uploads")
      .insert({
        owner_id: input.ownerId,
        payment_link_id: input.paymentLinkId,
        field_id: input.fieldId,
        storage_path: input.storagePath,
        original_name: input.originalName,
        content_type: input.contentType,
        size_bytes: input.sizeBytes,
        status: "pending",
        expires_at: input.expiresAt,
      })
      .select("*")
      .single<Row>();

    if (error) this.fail("createCheckoutUpload", error);
    return mapCheckoutUpload(data);
  }

  async getCheckoutUpload(id: string): Promise<CheckoutUploadRecord | null> {
    const { data, error } = await this.client
      .from("checkout_uploads")
      .select("*")
      .eq("id", id)
      .maybeSingle<Row>();

    if (error) this.fail("getCheckoutUpload", error);
    return data ? mapCheckoutUpload(data) : null;
  }

  async getOwnedCheckoutUpload(
    ownerId: string,
    linkId: string,
    uploadId: string,
  ): Promise<CheckoutUploadRecord | null> {
    const { data, error } = await this.client
      .from("checkout_uploads")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("payment_link_id", linkId)
      .eq("id", uploadId)
      .eq("status", "verified")
      .maybeSingle<Row>();

    if (error) this.fail("getOwnedCheckoutUpload", error);
    return data ? mapCheckoutUpload(data) : null;
  }

  async markCheckoutUploadVerified(input: {
    id: string;
    contentType: string;
    sizeBytes: number;
    checksumSha256: string;
  }): Promise<void> {
    const { error } = await this.client
      .from("checkout_uploads")
      .update({
        status: "verified",
        content_type: input.contentType,
        size_bytes: input.sizeBytes,
        checksum_sha256: input.checksumSha256,
        verified_at: new Date().toISOString(),
      })
      .eq("id", input.id);

    if (error) this.fail("markCheckoutUploadVerified", error);
  }

  async markCheckoutUploadRejected(id: string): Promise<void> {
    const { error } = await this.client
      .from("checkout_uploads")
      .update({ status: "rejected" })
      .eq("id", id);

    if (error) this.fail("markCheckoutUploadRejected", error);
  }

  async claimCheckoutUploads(input: {
    ownerId: string;
    linkId: string;
    submissionId: string;
    uploadIds: string[];
  }): Promise<string[]> {
    if (input.uploadIds.length === 0) return [];

    const { data, error } = await this.client
      .from("checkout_uploads")
      .update({ submission_id: input.submissionId })
      .eq("owner_id", input.ownerId)
      .eq("payment_link_id", input.linkId)
      .eq("status", "verified")
      .in("id", input.uploadIds)
      .or(`submission_id.is.null,submission_id.eq.${input.submissionId}`)
      .select("id");

    if (error) this.fail("claimCheckoutUploads", error);
    return ((data ?? []) as Row[]).map((row) => text(row.id));
  }

  async attachCheckoutUploadsToPayment(input: {
    ownerId: string;
    submissionId: string;
    paymentId: string;
  }): Promise<void> {
    const { error } = await this.client
      .from("checkout_uploads")
      .update({ payment_id: input.paymentId })
      .eq("owner_id", input.ownerId)
      .eq("submission_id", input.submissionId);

    if (error) this.fail("attachCheckoutUploadsToPayment", error);
  }

  async listExpiredPendingUploads(
    before: string,
    limit: number,
  ): Promise<Array<Pick<CheckoutUploadRecord, "id" | "storagePath">>> {
    const { data, error } = await this.client
      .from("checkout_uploads")
      .select("id, storage_path")
      .eq("status", "pending")
      .lt("expires_at", before)
      .order("expires_at", { ascending: true })
      .limit(limit);

    if (error) this.fail("listExpiredPendingUploads", error);
    return ((data ?? []) as Row[]).map((row) => ({
      id: text(row.id),
      storagePath: text(row.storage_path),
    }));
  }

  async listCheckoutUploadsForLink(
    ownerId: string,
    linkId: string,
  ): Promise<Array<Pick<CheckoutUploadRecord, "id" | "storagePath">>> {
    const { data, error } = await this.client
      .from("checkout_uploads")
      .select("id, storage_path")
      .eq("owner_id", ownerId)
      .eq("payment_link_id", linkId)
      .order("created_at", { ascending: true });

    if (error) this.fail("listCheckoutUploadsForLink", error);
    return ((data ?? []) as Row[]).map((row) => ({
      id: text(row.id),
      storagePath: text(row.storage_path),
    }));
  }

  async deleteCheckoutUpload(id: string): Promise<void> {
    const { error } = await this.client
      .from("checkout_uploads")
      .delete()
      .eq("id", id);
    if (error) this.fail("deleteCheckoutUpload", error);
  }

  async createFxQuote(input: CreateFxQuoteInput): Promise<FxQuoteRecord> {
    const { data, error } = await this.client
      .from("fx_quotes")
      .insert({
        owner_id: input.ownerId,
        payment_link_id: input.paymentLinkId,
        base_currency: input.baseCurrency,
        base_amount_minor: input.baseAmountMinor,
        quote_currency: input.quoteCurrency,
        rate: input.rate,
        markup_bps: input.markupBps,
        converted_amount_minor: input.convertedAmountMinor,
        source: input.source,
        source_timestamp: input.sourceTimestamp,
        expires_at: input.expiresAt,
      })
      .select("*")
      .single<Row>();

    if (error) this.fail("createFxQuote", error);
    return mapFxQuote(data);
  }

  async getFxQuote(id: string): Promise<FxQuoteRecord | null> {
    const { data, error } = await this.client
      .from("fx_quotes")
      .select("*")
      .eq("id", id)
      .maybeSingle<Row>();

    if (error) this.fail("getFxQuote", error);
    return data ? mapFxQuote(data) : null;
  }

  async consumeFxQuote(id: string, paymentId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("fx_quotes")
      .update({ consumed_payment_id: paymentId })
      .eq("id", id)
      .is("consumed_payment_id", null)
      .select("id")
      .maybeSingle<Row>();

    if (error) this.fail("consumeFxQuote", error);
    return Boolean(data);
  }

  async saveExchangeRateSnapshot(
    input: ExchangeRateSnapshotInput,
  ): Promise<StoredExchangeRateSnapshot> {
    const { data, error } = await this.client
      .from("exchange_rate_snapshots")
      .insert({
        provider: input.provider,
        base_currency: input.baseCurrency,
        rates: input.rates,
        source_timestamp: input.sourceTimestamp,
        next_update_at: input.nextUpdateAt,
        fetched_at: input.fetchedAt,
      })
      .select("id, provider, base_currency, rates, source_timestamp, next_update_at, fetched_at")
      .single<Row>();

    if (error) this.fail("saveExchangeRateSnapshot", error);
    return mapExchangeRateSnapshot(data);
  }

  async getLatestExchangeRateSnapshot(
    provider: string,
    baseCurrency: string,
  ): Promise<StoredExchangeRateSnapshot | null> {
    const { data, error } = await this.client
      .from("exchange_rate_snapshots")
      .select("id, provider, base_currency, rates, source_timestamp, next_update_at, fetched_at")
      .eq("provider", provider)
      .eq("base_currency", baseCurrency)
      .order("source_timestamp", { ascending: false })
      .limit(1)
      .maybeSingle<Row>();

    if (error) this.fail("getLatestExchangeRateSnapshot", error);
    return data ? mapExchangeRateSnapshot(data) : null;
  }

  /**
   * Amount allocated to the merchant for each payment.
   *
   * The settlement ledger (`payout_items`) is authoritative; the accrued
   * platform commission is the fallback; the payment's split-rate snapshot is
   * the last resort for a successful payment whose ledger row is missing.
   * Only collected statuses can have an allocation.
   */
  private async merchantAllocationByPayment(
    rows: Row[],
  ): Promise<Map<string, number>> {
    const allocations = new Map<string, number>();
    const ids = rows.map((row) => text(row.id)).filter(Boolean);
    if (ids.length === 0) return allocations;

    const [settlementQuery, commissionQuery, adjustmentQuery] =
      await Promise.all([
        this.client
          .from("payout_items")
          .select("payment_id, amount_minor")
          .in("payment_id", ids),
        this.client
          .from("platform_commissions")
          .select("payment_id, amount_minor, status")
          .in("payment_id", ids),
        this.client
          .from("financial_adjustments")
          .select("payment_id, amount_minor")
          .in("payment_id", ids)
          .eq("party", "merchant")
          .eq("status", "applied"),
      ]);

    if (settlementQuery.error) {
      this.logger.warn(
        { err: settlementQuery.error },
        "Settlement allocations could not be loaded",
      );
    }

    const commissions = new Map<string, number>();
    if (commissionQuery.error) {
      this.logger.warn(
        { err: commissionQuery.error },
        "Commission allocations could not be loaded",
      );
    } else {
      for (const row of (commissionQuery.data ?? []) as Row[]) {
        if (text(row.status) === "waived") continue;
        const paymentId = text(row.payment_id);
        commissions.set(
          paymentId,
          (commissions.get(paymentId) ?? 0) + number(row.amount_minor),
        );
      }
    }

    const settled = new Map<string, number>();
    for (const row of (settlementQuery.data ?? []) as Row[]) {
      settled.set(text(row.payment_id), number(row.amount_minor));
    }

    const adjustmentTotals = new Map<string, number>();
    if (adjustmentQuery.error) {
      this.logger.warn(
        { err: adjustmentQuery.error },
        "Merchant ledger adjustments could not be loaded",
      );
    } else {
      for (const row of (adjustmentQuery.data ?? []) as Row[]) {
        const paymentId = text(row.payment_id);
        adjustmentTotals.set(
          paymentId,
          (adjustmentTotals.get(paymentId) ?? 0) + number(row.amount_minor),
        );
      }
    }

    for (const row of rows) {
      const id = text(row.id);
      const status = mapPaymentStatus(row.status);

      let allocation: number | null = null;
      if (settled.has(id)) {
        allocation = settled.get(id)!;
      } else if (commissions.has(id)) {
        allocation = number(row.amount_minor) - commissions.get(id)!;
      } else if (
        ["successful", "partially_refunded", "refunded", "disputed"].includes(
          status,
        )
      ) {
        const amountMinor = number(row.amount_minor);
        const rateBps =
          row.commission_rate_bps === null ||
          row.commission_rate_bps === undefined
            ? 100
            : number(row.commission_rate_bps);
        allocation =
          amountMinor - Math.floor((amountMinor * rateBps) / 10_000);
      }

      if (allocation !== null) {
        // Applied refund/dispute reversals are already negative; show the
        // merchant's current balance, never below zero.
        allocations.set(
          id,
          Math.max(0, allocation + (adjustmentTotals.get(id) ?? 0)),
        );
      }
    }

    return allocations;
  }

  async listTransactions(
    ownerId: string,
    options: ListOptions,
  ): Promise<ListResult<Transaction>> {
    let query = this.client
      .from("payments")
      .select(
        "id, reference, customer_name, description, amount_minor, commission_rate_bps, currency, created_at, status",
        { count: "exact" },
      )
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status) query = query.eq("status", options.status);
    if (options.search) {
      const search = sanitizePostgrestSearch(options.search);
      if (search) query = query.ilike("reference", `%${search}%`);
    }
    if (options.from) query = query.gte("created_at", options.from);
    if (options.to) query = query.lte("created_at", options.to);

    const { data, error, count } = await query;
    if (error) this.fail("listTransactions", error);

    const rows = (data ?? []) as Row[];
    const allocations = await this.merchantAllocationByPayment(rows);

    return {
      items: rows.map((row) =>
        mapTransaction(row, allocations.get(text(row.id)) ?? null),
      ),
      total: count ?? 0,
    };
  }

  async getPrimaryPaymentCurrency(ownerId: string): Promise<string | null> {
    // Prefer money that was actually collected; fall back to the latest
    // attempt so a brand-new merchant still sees the currency they used.
    const collected = await this.client
      .from("payments")
      .select("currency")
      .eq("owner_id", ownerId)
      .in("status", [
        "successful",
        "partially_refunded",
        "refunded",
        "disputed",
      ])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<{ currency: string }>();

    if (collected.error) this.fail("getPrimaryPaymentCurrency.collected", collected.error);
    if (collected.data?.currency) return collected.data.currency.toUpperCase();

    const latest = await this.client
      .from("payments")
      .select("currency")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<{ currency: string }>();

    if (latest.error) this.fail("getPrimaryPaymentCurrency.latest", latest.error);
    return latest.data?.currency ? latest.data.currency.toUpperCase() : null;
  }

  async getTransaction(ownerId: string, id: string): Promise<Transaction | null> {
    const { data, error } = await this.client
      .from("payments")
      .select(
        "id, reference, customer_name, description, amount_minor, commission_rate_bps, currency, created_at, status",
      )
      .eq("owner_id", ownerId)
      .eq("id", id)
      .maybeSingle<Row>();

    if (error) this.fail("getTransaction", error);
    if (!data) return null;

    const allocations = await this.merchantAllocationByPayment([data]);
    return mapTransaction(data, allocations.get(text(data.id)) ?? null);
  }

  async listCustomers(
    ownerId: string,
    options: ListOptions,
  ): Promise<ListResult<Customer>> {
    let query = this.client
      .from("customers")
      .select(
        "id, name, email, phone, payments_count, total_paid_minor, currency, created_at",
        { count: "exact" },
      )
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.search) {
      const search = sanitizePostgrestSearch(options.search);
      if (search) {
        query = query.or(
          `name.ilike.%${search}%,email.ilike.%${search}%`,
        );
      }
    }

    const { data, error, count } = await query;
    if (error) this.fail("listCustomers", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        id: text(row.id),
        name: text(row.name),
        email: nullableText(row.email),
        phone: nullableText(row.phone),
        paymentCount: number(row.payments_count),
        totalPaidMinor: number(row.total_paid_minor),
        currency: text(row.currency),
        createdAt: iso(row.created_at),
      })),
      total: count ?? 0,
    };
  }

  /**
   * Merchant ledger adjustments keyed by payment id. The settlement row keeps
   * its original amount; callers show the adjustment separately instead of
   * rewriting financial history.
   */
  private async settlementAdjustmentsByPayment(
    rows: Row[],
  ): Promise<Map<string, number>> {
    const paymentIds = rows
      .map((row) => {
        const metadata =
          row.metadata && typeof row.metadata === "object"
            ? (row.metadata as Row)
            : {};
        return text(metadata.paymentId);
      })
      .filter(Boolean);

    const totals = new Map<string, number>();
    if (paymentIds.length === 0) return totals;

    const { data, error } = await this.client
      .from("financial_adjustments")
      .select("payment_id, amount_minor")
      .in("payment_id", paymentIds)
      .eq("status", "applied");

    if (error) {
      // A read failure must not hide the settlement list; the adjustment is
      // simply unknown and reported as zero.
      this.logger.warn(
        { err: error },
        "Settlement adjustments could not be loaded",
      );
      return totals;
    }

    for (const row of (data ?? []) as Row[]) {
      const id = text(row.payment_id);
      totals.set(id, (totals.get(id) ?? 0) + number(row.amount_minor));
    }
    return totals;
  }

  async listPayouts(
    ownerId: string,
    options: ListOptions,
  ): Promise<ListResult<Payout>> {
    let query = this.client
      .from("payouts")
      .select(
        "id, reference, amount_minor, currency, status, period_start, period_end, metadata, provider, provider_payout_id, created_at, updated_at",
        { count: "exact" },
      )
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status) query = query.eq("status", options.status);

    const { data, error, count } = await query;
    if (error) this.fail("listPayouts", error);

    const rows = (data ?? []) as Row[];
    const adjustments = await this.settlementAdjustmentsByPayment(rows);

    return {
      items: rows.map((row) => {
        const payout = mapPayout(row);
        const metadata =
          row.metadata && typeof row.metadata === "object"
            ? (row.metadata as Row)
            : {};
        payout.adjustmentsMinor =
          adjustments.get(text(metadata.paymentId)) ?? 0;
        return payout;
      }),
      total: count ?? 0,
    };
  }

  async payoutTotalsByCurrency(
    ownerId: string,
  ): Promise<PayoutStatusTotal[] | null> {
    const { data, error } = await this.client.rpc("merchant_payout_summary", {
      p_owner_id: ownerId,
    });

    if (error) {
      if (isMissingRpc(error)) return null;
      this.fail("payoutTotalsByCurrency", error);
    }

    return ((data ?? []) as Row[]).map((row) => ({
      currency: text(row.currency),
      status: text(row.status) as PayoutStatusTotal["status"],
      amountMinor: number(row.amount_minor),
      count: number(row.payout_count),
      lastPayoutAt: nullableText(row.last_payout_at),
    }));
  }

  async listPendingPayouts(options: {
    limit: number;
    ownerId?: string;
    createdAfterIso?: string;
  }): Promise<PendingPayoutRecord[]> {
    let query = this.client
      .from("payouts")
      .select("id, owner_id, reference, amount_minor, currency, status, created_at")
      .in("status", ["pending", "processing"])
      .order("created_at", { ascending: true })
      .limit(options.limit);

    if (options.ownerId) query = query.eq("owner_id", options.ownerId);
    if (options.createdAfterIso) {
      query = query.gte("created_at", options.createdAfterIso);
    }

    const { data, error } = await query;
    if (error) this.fail("listPendingPayouts", error);

    return ((data ?? []) as Row[]).map((row) => ({
      id: text(row.id),
      ownerId: text(row.owner_id),
      reference: text(row.reference),
      amountMinor: number(row.amount_minor),
      currency: text(row.currency),
      status: text(row.status) as PendingPayoutRecord["status"],
      createdAt: iso(row.created_at),
    }));
  }

  async getPayoutByOwnerReference(
    ownerId: string,
    reference: string,
  ): Promise<Payout | null> {
    const { data, error } = await this.client
      .from("payouts")
      .select(PAYOUT_COLUMNS)
      .eq("owner_id", ownerId)
      .eq("reference", reference)
      .maybeSingle<Row>();

    if (error) this.fail("getPayoutByOwnerReference", error);
    return data ? mapPayout(data) : null;
  }

  async markPayoutSettled(
    input: MarkPayoutSettledInput,
  ): Promise<MarkPayoutSettledResult> {
    const read = async (id: string) => {
      const { data, error } = await this.client
        .from("payouts")
        .select(PAYOUT_COLUMNS)
        .eq("id", id)
        .maybeSingle<Row>();
      if (error) this.fail("markPayoutSettled.read", error);
      return data;
    };

    const existing = await read(input.payoutId);
    if (!existing) return { outcome: "skipped", payout: null };

    const existingMeta =
      existing.metadata &&
      typeof existing.metadata === "object" &&
      !Array.isArray(existing.metadata)
        ? (existing.metadata as Row)
        : {};
    const existingStatus = text(existing.status);

    if (existingStatus === "paid") {
      const sameSettlement =
        nullableText(existingMeta.settlementReference) ===
          input.settlementReference &&
        nullableText(existingMeta.settlementTransactionId) ===
          input.settlementTransactionId;
      return {
        outcome: sameSettlement ? "already_settled" : "skipped",
        payout: mapPayout(existing),
      };
    }

    if (existingStatus !== "pending" && existingStatus !== "processing") {
      return { outcome: "skipped", payout: mapPayout(existing) };
    }

    const mergedMetadata = {
      ...existingMeta,
      settlementId: input.settlementId,
      settlementReference: input.settlementReference,
      settlementTransactionId: input.settlementTransactionId,
      settledAt: input.settledAt,
      settlementAmountMinor: input.settlementAmountMinor,
      settlementCurrency: input.settlementCurrency,
      settlementPaymentReference: input.paymentReference,
    };

    // Compare-and-set: only one writer can move this row out of its current
    // non-terminal status, so a duplicate settlement can never pay it twice.
    const { data, error } = await this.client
      .from("payouts")
      .update({ status: "paid", metadata: mergedMetadata })
      .eq("id", input.payoutId)
      .eq("status", existingStatus)
      .select(PAYOUT_COLUMNS);

    if (error) this.fail("markPayoutSettled.update", error);

    const updated = ((data ?? []) as Row[])[0];
    if (updated) return { outcome: "updated", payout: mapPayout(updated) };

    // Another writer won the race. Report whether it stored this settlement.
    const current = await read(input.payoutId);
    if (!current) return { outcome: "skipped", payout: null };
    const currentMeta =
      current.metadata &&
      typeof current.metadata === "object" &&
      !Array.isArray(current.metadata)
        ? (current.metadata as Row)
        : {};
    const sameSettlement =
      text(current.status) === "paid" &&
      nullableText(currentMeta.settlementReference) ===
        input.settlementReference &&
      nullableText(currentMeta.settlementTransactionId) ===
        input.settlementTransactionId;

    return {
      outcome: sameSettlement ? "already_settled" : "skipped",
      payout: mapPayout(current),
    };
  }

  async getReportSummary(ownerId: string, range: ReportRange): Promise<ReportSummary> {
    const { data, error } = await this.client.rpc("get_owner_report_summary", {
      p_owner_id: ownerId,
      p_currency: range.currency,
      p_from: range.from,
      p_to: range.to,
    });

    if (error) this.fail("getReportSummary", error);

    const raw = (data ?? {}) as Row;
    return {
      currency: text(raw.currency) || range.currency,
      from: range.from,
      to: range.to,
      grossMinor: number(raw.grossMinor ?? raw.gross_minor),
      commissionMinor: number(raw.commissionMinor ?? raw.commission_minor),
      netMinor: number(raw.netMinor ?? raw.net_minor),
      successfulCount: number(raw.successfulCount ?? raw.successful_count),
      refundedMinor: number(raw.refundedMinor ?? raw.refunded_minor),
    };
  }

  async findOrCreateCustomer(
    ownerId: string,
    input: CustomerInput,
  ): Promise<string | null> {
    if (input.email) {
      const { data: existing, error: findError } = await this.client
        .from("customers")
        .select("id")
        .eq("owner_id", ownerId)
        .eq("email", input.email.toLowerCase())
        .maybeSingle<{ id: string }>();

      if (findError) this.fail("findOrCreateCustomer.find", findError);
      if (existing) return existing.id;
    }

    const { data, error } = await this.client
      .from("customers")
      .insert({
        owner_id: ownerId,
        name: input.name,
        email: input.email ? input.email.toLowerCase() : null,
        phone: input.phone,
      })
      .select("id")
      .single<{ id: string }>();

    if (error) {
      if (error.code === "23505" && input.email) {
        const { data: existing } = await this.client
          .from("customers")
          .select("id")
          .eq("owner_id", ownerId)
          .eq("email", input.email.toLowerCase())
          .maybeSingle<{ id: string }>();
        return existing?.id ?? null;
      }
      this.fail("findOrCreateCustomer.insert", error);
    }

    return data?.id ?? null;
  }

  async createPayment(input: CreatePaymentInput): Promise<StoredPayment> {
    const { data, error } = await this.client
      .from("payments")
      .insert({
        owner_id: input.ownerId,
        payment_link_id: input.paymentLinkId,
        customer_id: input.customerId,
        reference: input.reference,
        provider: input.provider,
        amount_minor: input.amountMinor,
        currency: input.currency,
        base_amount_minor: input.baseAmountMinor,
        base_currency: input.baseCurrency,
        fx_quote_id: input.fxQuoteId,
        fx_rate: input.fxRate,
        fx_rate_source: input.fxRateSource,
        fx_rate_at: input.fxRateAt,
        status: input.status,
        net_amount_minor: input.netAmountMinor ?? null,
        commission_rate_bps: input.commissionRateBps ?? null,
        customer_name: input.customerName,
        customer_email: input.customerEmail,
        customer_phone: input.customerPhone,
        description: input.description,
        idempotency_key: input.idempotencyKey,
        metadata:
          Object.keys(input.customFieldResponses).length > 0
            ? { customFields: input.customFieldResponses }
            : {},
      })
      .select("*")
      .single<Row>();

    if (error) {
      if (error.code === "23505" && input.idempotencyKey) {
        const existing = await this.getPaymentByIdempotencyKey(
          input.ownerId,
          input.idempotencyKey,
        );
        if (existing) return existing;
      }
      if (error.code === "23505") {
        throw ApiError.conflict("A payment with this reference already exists.");
      }
      this.fail("createPayment", error);
    }

    return mapStoredPayment(data);
  }

  private async getPaymentByIdempotencyKey(
    ownerId: string,
    key: string,
  ): Promise<StoredPayment | null> {
    const { data, error } = await this.client
      .from("payments")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("idempotency_key", key)
      .maybeSingle<Row>();

    if (error) this.fail("getPaymentByIdempotencyKey", error);
    return data ? mapStoredPayment(data) : null;
  }

  async getPaymentByReference(reference: string): Promise<StoredPayment | null> {
    const { data, error } = await this.client
      .from("payments")
      .select("*")
      .eq("reference", reference)
      .maybeSingle<Row>();

    if (error) this.fail("getPaymentByReference", error);
    return data ? mapStoredPayment(data) : null;
  }

  async getPaymentByProviderReference(
    provider: string,
    providerPaymentId: string,
  ): Promise<StoredPayment | null> {
    const { data, error } = await this.client
      .from("payments")
      .select("*")
      .eq("provider", provider)
      .eq("provider_payment_id", providerPaymentId)
      .maybeSingle<Row>();

    if (error) this.fail("getPaymentByProviderReference", error);
    return data ? mapStoredPayment(data) : null;
  }

  async markPaymentVerified(input: {
    paymentId: string;
    status: PaymentStatus;
    providerPaymentId: string | null;
    providerStatus: string | null;
    paymentMethod?: string | null;
    expectedStatus?: PaymentStatus;
  }): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const update: Row = {
      status: input.status,
      provider_payment_id: input.providerPaymentId,
      provider_status: input.providerStatus,
      updated_at: nowIso,
    };
    // A refund or dispute must keep the original verification timestamp; a
    // failed/cancelled/pending transition clears it. See the helper for the
    // full rule.
    const verifiedAt = verifiedAtForStatus(input.status, nowIso);
    if (verifiedAt !== undefined) update.verified_at = verifiedAt;
    if (input.paymentMethod !== undefined) {
      update.payment_method = input.paymentMethod;
    }

    let query = this.client
      .from("payments")
      .update(update)
      .eq("id", input.paymentId);
    // Compare-and-set so a slower, stale writer cannot overwrite a status
    // that another webhook/callback/sweep already verified.
    if (input.expectedStatus) {
      query = query.eq("status", input.expectedStatus);
    }

    const { data, error } = await query.select("id");

    if (error) this.fail("markPaymentVerified", error);
    // false means the compare-and-set found a newer status; callers must not
    // accrue or notify as if their write won.
    return (data?.length ?? 0) > 0;
  }

  async setPaymentCheckout(input: {
    paymentId: string;
    providerPaymentId: string;
    checkoutUrl: string;
  }): Promise<void> {
    const { error } = await this.client
      .from("payments")
      .update({
        provider_payment_id: input.providerPaymentId,
        provider_checkout_url: input.checkoutUrl,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.paymentId);

    if (error) this.fail("setPaymentCheckout", error);
  }

  async createCommission(input: {
    paymentId: string;
    ownerId: string;
    rateBps: number;
    amountMinor: number;
    currency: string;
  }): Promise<void> {
    const { error } = await this.client.from("platform_commissions").upsert(
      {
        payment_id: input.paymentId,
        owner_id: input.ownerId,
        rate_bps: input.rateBps,
        amount_minor: input.amountMinor,
        currency: input.currency,
        status: "accrued",
      },
      { onConflict: "payment_id", ignoreDuplicates: true },
    );

    if (error) this.fail("createCommission", error);
  }

  async recordSettlementForPayment(input: {
    paymentId: string;
    ownerId: string;
    reference: string;
    amountMinor: number;
    currency: string;
    provider: string;
    commissionBps: number;
  }): Promise<void> {
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) return;

    // Snapshot the destination in effect when this ledger row is created.
    // A later bank-account change must never rewrite what history shows.
    const payoutAccount = await this.getPayoutAccount(input.ownerId)
      .then((account) => account.payout)
      .catch(() => null);

    // Deterministic reference makes retries idempotent (unique constraint).
    const reference = `po_${input.reference}`;
    const { data, error } = await this.client
      .from("payouts")
      .upsert(
        {
          owner_id: input.ownerId,
          reference,
          amount_minor: input.amountMinor,
          currency: input.currency,
          status: "pending",
          provider: input.provider,
          provider_payout_id: null,
          metadata: {
            paymentId: input.paymentId,
            paymentReference: input.reference,
            commissionBps: input.commissionBps,
            source: "provider_split",
            ...(payoutAccount
              ? {
                  destinationBankName: payoutAccount.bankName,
                  destinationAccountNumber: payoutAccount.accountNumber,
                  destinationAccountName:
                    payoutAccount.verifiedAccountName,
                }
              : {}),
          },
        },
        { onConflict: "reference", ignoreDuplicates: true },
      )
      .select("id")
      .maybeSingle<{ id: string }>();

    if (error) this.fail("recordSettlementForPayment", error);

    let payoutId = data?.id;
    if (!payoutId) {
      const { data: existing, error: findError } = await this.client
        .from("payouts")
        .select("id")
        .eq("reference", reference)
        .maybeSingle<{ id: string }>();
      if (findError) this.fail("recordSettlementForPayment.find", findError);
      payoutId = existing?.id;
    }
    if (!payoutId) return;

    const { error: itemError } = await this.client.from("payout_items").upsert(
      {
        payout_id: payoutId,
        payment_id: input.paymentId,
        amount_minor: input.amountMinor,
      },
      { onConflict: "payment_id", ignoreDuplicates: true },
    );
    if (itemError) this.fail("recordSettlementForPayment.item", itemError);
  }

  async getCommissionForPayment(paymentId: string): Promise<number | null> {
    const { data, error } = await this.client
      .from("platform_commissions")
      .select("amount_minor")
      .eq("payment_id", paymentId)
      .maybeSingle<{ amount_minor: number | string }>();

    if (error) this.fail("getCommissionForPayment", error);
    return data ? number(data.amount_minor) : null;
  }

  async recordProviderFee(input: {
    paymentId: string;
    ownerId: string;
    currency: string;
    providerFeeMinor: number;
    providerChargedMinor: number | null;
  }): Promise<void> {
    // Evidence only. The Paystack fee is paid by the customer (dashboard
    // pass-fee setting) or deducted by Paystack; it is never booked as SHONAX
    // revenue or as a merchant earning.
    const update: Row = { provider_fee_minor: input.providerFeeMinor };
    if (input.providerChargedMinor !== null) {
      update.provider_charged_minor = input.providerChargedMinor;
    }

    const { error } = await this.client
      .from("payments")
      .update(update)
      .eq("id", input.paymentId);

    if (error) this.fail("recordProviderFee", error);
  }

  async insertFinancialAdjustments(
    entries: FinancialAdjustmentInput[],
  ): Promise<void> {
    if (entries.length === 0) return;

    const { error } = await this.client.from("financial_adjustments").upsert(
      entries.map((entry) => ({
        adjustment_key: entry.adjustmentKey,
        payment_id: entry.paymentId,
        owner_id: entry.ownerId,
        refund_id: entry.refundId ?? null,
        dispute_id: entry.disputeId ?? null,
        kind: entry.kind,
        party: entry.party,
        amount_minor: entry.amountMinor,
        currency: entry.currency,
        status: entry.status ?? "applied",
        provider_reference: entry.providerReference ?? null,
        metadata: entry.metadata ?? {},
      })),
      { onConflict: "adjustment_key", ignoreDuplicates: true },
    );

    if (error) this.fail("insertFinancialAdjustments", error);
  }

  async setFinancialAdjustmentStatus(
    adjustmentKeys: string[],
    status: "applied" | "reversed",
  ): Promise<void> {
    if (adjustmentKeys.length === 0) return;

    const { error } = await this.client
      .from("financial_adjustments")
      .update({ status, updated_at: new Date().toISOString() })
      .in("adjustment_key", adjustmentKeys);

    if (error) this.fail("setFinancialAdjustmentStatus", error);
  }

  async listFinancialAdjustmentsForPayment(
    paymentId: string,
  ): Promise<FinancialAdjustment[]> {
    const { data, error } = await this.client
      .from("financial_adjustments")
      .select(
        "id, adjustment_key, payment_id, owner_id, refund_id, dispute_id, kind, party, amount_minor, currency, status, provider_reference, metadata, created_at, updated_at",
      )
      .eq("payment_id", paymentId)
      .order("created_at", { ascending: true });

    if (error) this.fail("listFinancialAdjustmentsForPayment", error);

    return ((data ?? []) as Row[]).map((row) => ({
      id: text(row.id),
      adjustmentKey: text(row.adjustment_key),
      paymentId: text(row.payment_id),
      ownerId: text(row.owner_id),
      refundId: nullableText(row.refund_id),
      disputeId: nullableText(row.dispute_id),
      kind: text(row.kind) as FinancialAdjustment["kind"],
      party: text(row.party) as FinancialAdjustment["party"],
      amountMinor: number(row.amount_minor),
      currency: text(row.currency),
      status: text(row.status) as FinancialAdjustment["status"],
      providerReference: nullableText(row.provider_reference),
      metadata:
        row.metadata && typeof row.metadata === "object"
          ? (row.metadata as Record<string, unknown>)
          : {},
      createdAt: iso(row.created_at),
      updatedAt: iso(row.updated_at),
    }));
  }

  async findRefundByProviderReference(
    providerReference: string,
    paymentId?: string,
  ): Promise<StoredRefund | null> {
    let query = this.client
      .from("refunds")
      .select(
        "id, payment_id, owner_id, amount_minor, currency, status, reason, provider_refund_id, provider_refund_reference, created_at",
      )
      .eq("provider_refund_reference", providerReference);
    if (paymentId) query = query.eq("payment_id", paymentId);

    const { data, error } = await query.maybeSingle<Row>();

    if (error) this.fail("findRefundByProviderReference", error);
    return data ? mapStoredRefund(data) : null;
  }

  async findPendingRefundForPayment(
    paymentId: string,
    amountMinor: number,
  ): Promise<StoredRefund | null> {
    const { data, error } = await this.client
      .from("refunds")
      .select(
        "id, payment_id, owner_id, amount_minor, currency, status, reason, provider_refund_id, provider_refund_reference, created_at",
      )
      .eq("payment_id", paymentId)
      .eq("amount_minor", amountMinor)
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle<Row>();

    if (error) this.fail("findPendingRefundForPayment", error);
    return data ? mapStoredRefund(data) : null;
  }

  async upsertDispute(input: {
    paymentId: string;
    ownerId: string;
    providerDisputeId: string | null;
    amountMinor: number;
    currency: string;
    status: string;
    reason: string | null;
    resolution?: string | null;
  }): Promise<DisputeRecord> {
    const existing = input.providerDisputeId
      ? await this.client
          .from("disputes")
          .select("id")
          .eq("provider_dispute_id", input.providerDisputeId)
          .eq("payment_id", input.paymentId)
          .eq("owner_id", input.ownerId)
          .maybeSingle<{ id: string }>()
      : null;

    if (existing?.error) this.fail("upsertDispute.find", existing.error);

    const resolved = ["won", "lost", "closed"].includes(input.status);
    const payload: Row = {
      payment_id: input.paymentId,
      owner_id: input.ownerId,
      provider_dispute_id: input.providerDisputeId,
      amount_minor: input.amountMinor,
      currency: input.currency,
      status: input.status,
      reason: input.reason,
      resolution: input.resolution ?? null,
      resolved_at: resolved ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    };

    const query = existing?.data?.id
      ? this.client.from("disputes").update(payload).eq("id", existing.data.id)
      : this.client
          .from("disputes")
          .upsert(payload, { onConflict: "payment_id" });

    const { data, error } = await query
      .select(
        "id, payment_id, owner_id, provider_dispute_id, status, resolution, amount_minor, currency, reason",
      )
      .single<Row>();

    if (error) this.fail("upsertDispute", error);

    return {
      id: text(data.id),
      paymentId: text(data.payment_id),
      ownerId: text(data.owner_id),
      providerDisputeId: nullableText(data.provider_dispute_id),
      status: text(data.status),
      resolution: nullableText(data.resolution),
      amountMinor: number(data.amount_minor),
      currency: text(data.currency),
      reason: nullableText(data.reason),
    };
  }

  async updateDispute(
    id: string,
    patch: { status?: string; resolution?: string | null },
  ): Promise<void> {
    const update: Row = { updated_at: new Date().toISOString() };
    if (patch.status !== undefined) {
      update.status = patch.status;
      if (["won", "lost", "closed"].includes(patch.status)) {
        update.resolved_at = new Date().toISOString();
      }
    }
    if (patch.resolution !== undefined) update.resolution = patch.resolution;

    const { error } = await this.client
      .from("disputes")
      .update(update)
      .eq("id", id);

    if (error) this.fail("updateDispute", error);
  }

  async getPaymentById(paymentId: string): Promise<StoredPayment | null> {
    const { data, error } = await this.client
      .from("payments")
      .select("*")
      .eq("id", paymentId)
      .maybeSingle<Row>();

    if (error) this.fail("getPaymentById", error);
    return data ? mapStoredPayment(data) : null;
  }

  async listPendingPaymentsForReconciliation(input: {
    createdAfterIso: string;
    createdBeforeIso: string;
    limit: number;
  }): Promise<StoredPayment[]> {
    const { data, error } = await this.client
      .from("payments")
      .select("*")
      .in("status", ["pending", "processing", "requires_action"])
      .not("provider_payment_id", "is", null)
      .gte("created_at", input.createdAfterIso)
      .lte("created_at", input.createdBeforeIso)
      .order("created_at", { ascending: true })
      .limit(input.limit);

    if (error) this.fail("listPendingPaymentsForReconciliation", error);
    return ((data ?? []) as Row[]).map(mapStoredPayment);
  }

  async recordProviderEvent(
    input: ProviderEventInput,
  ): Promise<ProviderEventRecord> {
    const { data, error } = await this.client
      .from("payment_provider_events")
      .insert({
        provider: input.provider,
        provider_event_id: input.providerEventId,
        event_type: input.eventType,
        payload: input.payload,
        signature_verified: input.signatureVerified,
      })
      .select("id")
      .single<{ id: string }>();

    if (error) {
      if (error.code === "23505") {
        const { data: existing, error: findError } = await this.client
          .from("payment_provider_events")
          .select("id, processed_at, processing_error")
          .eq("provider", input.provider)
          .eq("provider_event_id", input.providerEventId)
          .maybeSingle<{ id: string; processed_at: string | null; processing_error: string | null }>();

        if (findError) this.fail("recordProviderEvent.find", findError);
        return {
          id: existing?.id ?? "",
          duplicate: true,
          processedAt: existing?.processed_at ?? null,
          processingError: existing?.processing_error ?? null,
        };
      }
      this.fail("recordProviderEvent", error);
    }

    return { id: data.id, duplicate: false };
  }

  async claimProviderEvent(
    id: string,
    previousError: string | null,
  ): Promise<boolean> {
    const token = `processing:${randomUUID()}`;
    let query = this.client
      .from("payment_provider_events")
      .update({ processing_error: token, processed_at: null })
      .eq("id", id)
      .is("processed_at", null);

    query =
      previousError === null
        ? query.is("processing_error", null)
        : query.eq("processing_error", previousError);

    const { data, error } = await query.select("id").maybeSingle<{ id: string }>();
    if (error) this.fail("claimProviderEvent", error);
    return Boolean(data?.id);
  }

  async finishProviderEvent(
    id: string,
    status: "processed" | "failed",
    error?: string,
  ): Promise<void> {
    const { error: updateError } = await this.client
      .from("payment_provider_events")
      .update({
        processed_at: status === "processed" ? new Date().toISOString() : null,
        processing_error: error ?? null,
      })
      .eq("id", id);

    if (updateError) this.fail("finishProviderEvent", updateError);
  }

  async audit(input: AuditInput): Promise<void> {
    const { error } = await this.client.from("audit_logs").insert({
      actor_id: input.actorId,
      actor_role: input.actorRole,
      action: input.action,
      resource_type: input.resourceType,
      resource_id: input.resourceId,
      metadata: input.metadata,
      ip_address: input.ipAddress,
      user_agent: input.userAgent,
    });

    if (error) {
      // Security-sensitive audit writes must fail closed so callers cannot
      // complete a privileged action without an audit trail.
      this.fail("audit", error);
    }
  }

  async createNotification(
    input: CreateNotificationInput,
  ): Promise<CreateNotificationResult> {
    const { data, error } = await this.client
      .from("notifications")
      .insert({
        owner_id: input.ownerId,
        category: input.category,
        title: input.title,
        body: input.body,
        metadata: input.metadata,
        dedupe_key: input.dedupeKey,
        in_app: input.inApp,
      })
      .select("id")
      .maybeSingle<{ id: string }>();

    if (error) {
      // 23505 = unique_violation on (owner_id, dedupe_key): already sent.
      if ((error as { code?: string }).code === "23505") {
        const existing = await this.client
          .from("notifications")
          .select("id")
          .eq("owner_id", input.ownerId)
          .eq("dedupe_key", input.dedupeKey)
          .maybeSingle<{ id: string }>();
        if (existing.error) this.fail("createNotification.existing", existing.error);
        return { id: existing.data?.id ?? "", created: false };
      }
      this.fail("createNotification", error);
    }

    return { id: data?.id ?? "", created: true };
  }

  async listNotifications(
    ownerId: string,
    options: { limit: number; offset: number },
  ): Promise<NotificationList> {
    const [listResult, unreadResult] = await Promise.all([
      this.client
        .from("notifications")
        .select("id, category, title, body, metadata, read_at, created_at", {
          count: "exact",
        })
        .eq("owner_id", ownerId)
        .eq("in_app", true)
        .order("created_at", { ascending: false })
        .range(options.offset, options.offset + options.limit - 1),
      this.client
        .from("notifications")
        .select("id", { head: true, count: "exact" })
        .eq("owner_id", ownerId)
        .eq("in_app", true)
        .is("read_at", null),
    ]);

    if (listResult.error) this.fail("listNotifications", listResult.error);
    if (unreadResult.error) this.fail("listNotifications.unread", unreadResult.error);

    return {
      items: ((listResult.data ?? []) as Row[]).map(mapNotification),
      total: listResult.count ?? 0,
      unreadCount: unreadResult.count ?? 0,
    };
  }

  async markNotificationRead(ownerId: string, id: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("owner_id", ownerId)
      .eq("id", id)
      .is("read_at", null)
      .select("id");

    if (error) this.fail("markNotificationRead", error);
    if (data && data.length > 0) return true;

    const existing = await this.client
      .from("notifications")
      .select("id")
      .eq("owner_id", ownerId)
      .eq("id", id)
      .maybeSingle<{ id: string }>();
    if (existing.error) this.fail("markNotificationRead.existing", existing.error);
    return Boolean(existing.data);
  }

  async markAllNotificationsRead(ownerId: string): Promise<number> {
    const { data, error } = await this.client
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("owner_id", ownerId)
      .is("read_at", null)
      .select("id");

    if (error) this.fail("markAllNotificationsRead", error);
    return data?.length ?? 0;
  }

  async createAdminNotification(
    input: CreateAdminNotificationInput,
  ): Promise<CreateNotificationResult> {
    const { data, error } = await this.client
      .from("admin_notifications")
      .insert({
        category: input.category,
        title: input.title,
        body: input.body,
        metadata: input.metadata,
        dedupe_key: input.dedupeKey,
      })
      .select("id")
      .maybeSingle<{ id: string }>();

    if (error) {
      // 23505 = unique_violation on dedupe_key: this event was already shown.
      if ((error as { code?: string }).code === "23505") {
        const existing = await this.client
          .from("admin_notifications")
          .select("id")
          .eq("dedupe_key", input.dedupeKey)
          .maybeSingle<{ id: string }>();
        if (existing.error) {
          this.fail("createAdminNotification.existing", existing.error);
        }
        return { id: existing.data?.id ?? "", created: false };
      }
      this.fail("createAdminNotification", error);
    }

    return { id: data?.id ?? "", created: true };
  }

  async listAdminNotifications(options: {
    limit: number;
    offset: number;
    unreadOnly?: boolean;
  }): Promise<{ items: AdminNotification[]; total: number }> {
    let listQuery = this.client
      .from("admin_notifications")
      .select(
        "id, category, title, body, metadata, read_at, created_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.unreadOnly) listQuery = listQuery.is("read_at", null);

    const { data, error, count } = await listQuery;
    if (error) this.fail("listAdminNotifications", error);

    return {
      items: ((data ?? []) as Row[]).map(mapAdminNotification),
      total: count ?? 0,
    };
  }

  async adminNotificationUnreadCount(): Promise<number> {
    const { count, error } = await this.client
      .from("admin_notifications")
      .select("id", { head: true, count: "exact" })
      .is("read_at", null);

    if (error) this.fail("adminNotificationUnreadCount", error);
    return count ?? 0;
  }

  async markAdminNotificationRead(id: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("admin_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .is("read_at", null)
      .select("id");

    if (error) this.fail("markAdminNotificationRead", error);
    if (data && data.length > 0) return true;

    const existing = await this.client
      .from("admin_notifications")
      .select("id")
      .eq("id", id)
      .maybeSingle<{ id: string }>();
    if (existing.error) {
      this.fail("markAdminNotificationRead.existing", existing.error);
    }
    return Boolean(existing.data);
  }

  async markAllAdminNotificationsRead(): Promise<number> {
    const { data, error } = await this.client
      .from("admin_notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .select("id");

    if (error) this.fail("markAllAdminNotificationsRead", error);
    return data?.length ?? 0;
  }

  async createNotificationDelivery(input: NotificationDeliveryInput): Promise<string> {
    const { data, error } = await this.client
      .from("notification_deliveries")
      .insert({
        notification_id: input.notificationId,
        owner_id: input.ownerId,
        channel: input.channel,
        recipient: input.recipient,
        subject: input.subject,
        body: input.body,
        status: input.status,
        last_error: input.lastError,
        next_attempt_at: input.nextAttemptAt,
        action_url: input.actionUrl ?? null,
        action_label: input.actionLabel ?? null,
      })
      .select("id")
      .maybeSingle<{ id: string }>();

    if (error) {
      if ((error as { code?: string }).code === "23505") {
        const existing = await this.client
          .from("notification_deliveries")
          .select("id")
          .eq("notification_id", input.notificationId)
          .eq("channel", input.channel)
          .maybeSingle<{ id: string }>();
        if (existing.error) this.fail("createNotificationDelivery.existing", existing.error);
        return existing.data?.id ?? "";
      }
      this.fail("createNotificationDelivery", error);
    }

    return data?.id ?? "";
  }

  async updateNotificationDelivery(input: NotificationDeliveryUpdate): Promise<void> {
    const { error } = await this.client
      .from("notification_deliveries")
      .update({
        status: input.status,
        attempts: input.attempts,
        last_error: input.lastError,
        next_attempt_at: input.nextAttemptAt,
        provider_message_id: input.providerMessageId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id);

    if (error) this.fail("updateNotificationDelivery", error);
  }

  async listDueNotificationDeliveries(
    nowIso: string,
    limit: number,
  ): Promise<NotificationDeliveryRecord[]> {
    const { data, error } = await this.client
      .from("notification_deliveries")
      .select(
        "id, notification_id, owner_id, channel, recipient, subject, body, status, attempts, max_attempts, last_error, next_attempt_at, provider_message_id, action_url, action_label, created_at, updated_at",
      )
      .eq("status", "queued")
      .lte("next_attempt_at", nowIso)
      .order("next_attempt_at", { ascending: true })
      .limit(limit);

    if (error) this.fail("listDueNotificationDeliveries", error);
    return ((data ?? []) as Row[]).map(mapNotificationDelivery);
  }

  async replaceRecoveryCodes(ownerId: string, codeHashes: string[]): Promise<void> {
    const existing = await this.client
      .from("mfa_recovery_codes")
      .select("id")
      .eq("owner_id", ownerId);

    if (existing.error) this.fail("replaceRecoveryCodes.existing", existing.error);

    if (codeHashes.length > 0) {
      const { error } = await this.client
        .from("mfa_recovery_codes")
        .insert(codeHashes.map((codeHash) => ({ owner_id: ownerId, code_hash: codeHash })));
      if (error) this.fail("replaceRecoveryCodes.insert", error);
    }

    const oldIds = ((existing.data ?? []) as Row[]).map((row) => text(row.id));
    if (oldIds.length > 0) {
      const { error } = await this.client
        .from("mfa_recovery_codes")
        .delete()
        .in("id", oldIds);
      if (error) this.fail("replaceRecoveryCodes.delete", error);
    }
  }

  async listUnusedRecoveryCodes(ownerId: string): Promise<RecoveryCodeRecord[]> {
    const { data, error } = await this.client
      .from("mfa_recovery_codes")
      .select("id, code_hash, created_at")
      .eq("owner_id", ownerId)
      .is("used_at", null)
      .order("created_at", { ascending: true });

    if (error) this.fail("listUnusedRecoveryCodes", error);
    return ((data ?? []) as Row[]).map((row) => ({
      id: text(row.id),
      codeHash: text(row.code_hash),
      createdAt: iso(row.created_at),
    }));
  }

  async consumeRecoveryCode(ownerId: string, id: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("mfa_recovery_codes")
      .update({ used_at: new Date().toISOString() })
      .eq("owner_id", ownerId)
      .eq("id", id)
      .is("used_at", null)
      .select("id");

    if (error) this.fail("consumeRecoveryCode", error);
    return Boolean(data && data.length > 0);
  }

  async countUnusedRecoveryCodes(ownerId: string): Promise<number> {
    const { count, error } = await this.client
      .from("mfa_recovery_codes")
      .select("id", { head: true, count: "exact" })
      .eq("owner_id", ownerId)
      .is("used_at", null);

    if (error) this.fail("countUnusedRecoveryCodes", error);
    return count ?? 0;
  }

  async deleteRecoveryCodes(ownerId: string): Promise<void> {
    const { error } = await this.client
      .from("mfa_recovery_codes")
      .delete()
      .eq("owner_id", ownerId);

    if (error) this.fail("deleteRecoveryCodes", error);
  }

  async adminOverview(currency: string): Promise<AdminOverview> {
    const { data, error } = await this.client.rpc("get_admin_overview", {
      p_currency: currency,
    });

    if (error) this.fail("adminOverview", error);

    const raw = (data ?? {}) as Row;
    return {
      users: number(raw.users),
      activePaymentLinks: number(raw.activePaymentLinks ?? raw.active_payment_links),
      successfulPayments: number(raw.successfulPayments ?? raw.successful_payments),
      grossVolumeMinor: number(raw.grossVolumeMinor ?? raw.gross_volume_minor),
      currency: text(raw.currency) || currency,
      pendingPayouts: number(raw.pendingPayouts ?? raw.pending_payouts),
      openDisputes: number(raw.openDisputes ?? raw.open_disputes),
      databaseConnected: true,
      provider: { name: "none", configured: false },
    };
  }

  async adminFinancialSummary(
    currency: string,
  ): Promise<AdminFinancialSummary | null> {
    const { data, error } = await this.client.rpc("admin_financial_summary", {
      p_currency: currency,
    });

    if (error) {
      if (isMissingRpc(error)) return null;
      this.fail("adminFinancialSummary", error);
    }

    const raw = (data ?? {}) as Row;
    return {
      available: true,
      currency: text(raw.currency) || currency.toUpperCase(),
      merchantsTotal: number(raw.merchantsTotal),
      paymentLinksTotal: number(raw.paymentLinksTotal),
      merchantGrossMinor: number(raw.merchantGrossMinor),
      merchantRefundedMinor: number(raw.merchantRefundedMinor),
      merchantNetMinor: number(raw.merchantNetMinor),
      commissionAccruedMinor: number(raw.commissionAccruedMinor),
      commissionSettledMinor: number(raw.commissionSettledMinor),
      commissionWaivedMinor: number(raw.commissionWaivedMinor),
      settlementsPendingMinor: number(raw.settlementsPendingMinor),
      settlementsPendingCount: number(raw.settlementsPendingCount),
      settlementsPaidMinor: number(raw.settlementsPaidMinor),
      settlementsPaidCount: number(raw.settlementsPaidCount),
      refundsSucceededMinor: number(raw.refundsSucceededMinor),
      disputesOpenMinor: number(raw.disputesOpenMinor),
      disputesOpenCount: number(raw.disputesOpenCount),
    };
  }

  async adminListUsers(options: ListOptions): Promise<ListResult<AdminUser>> {
    let query = this.client
      .from("profiles")
      .select(
        "id, full_name, email, account_type, business_name, created_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.search) {
      const search = sanitizePostgrestSearch(options.search);
      if (search) {
        query = query.or(
          `full_name.ilike.%${search}%,email.ilike.%${search}%,business_name.ilike.%${search}%`,
        );
      }
    }

    const { data, error, count } = await query;
    if (error) this.fail("adminListUsers", error);

    const rows = (data ?? []) as Row[];
    const ids = rows.map((row) => text(row.id));
    const roles = new Map<string, Role>();

    if (ids.length > 0) {
      const { data: roleRows, error: roleError } = await this.client
        .from("user_roles")
        .select("user_id, role")
        .in("user_id", ids);

      if (roleError) this.fail("adminListUsers.roles", roleError);
      for (const row of (roleRows ?? []) as Row[]) {
        roles.set(text(row.user_id), text(row.role) as Role);
      }
    }

    return {
      items: rows.map((row) => ({
        id: text(row.id),
        email: text(row.email),
        fullName: text(row.full_name),
        accountType: text(row.account_type),
        businessName: nullableText(row.business_name),
        role: roles.get(text(row.id)) ?? "user",
        createdAt: iso(row.created_at),
      })),
      total: count ?? 0,
    };
  }

  async adminGetUser(userId: string): Promise<AdminUser | null> {
    const { data, error } = await this.client
      .from("profiles")
      .select("id, full_name, email, account_type, business_name, created_at")
      .eq("id", userId)
      .maybeSingle<Row>();

    if (error) this.fail("adminGetUser", error);
    if (!data) return null;

    const { data: roleRow, error: roleError } = await this.client
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle<Row>();

    if (roleError) this.fail("adminGetUser.role", roleError);

    return {
      id: text(data.id),
      email: text(data.email),
      fullName: text(data.full_name),
      accountType: text(data.account_type),
      businessName: nullableText(data.business_name),
      role: text(roleRow?.role) || "user",
      createdAt: iso(data.created_at),
    };
  }

  async profilesByIds(
    ids: string[],
  ): Promise<
    Record<
      string,
      { fullName: string; email: string; businessName: string | null }
    >
  > {
    const unique = [...new Set(ids.filter(Boolean))];
    if (unique.length === 0) return {};

    const { data, error } = await this.client
      .from("profiles")
      .select("id, full_name, email, business_name")
      .in("id", unique);

    if (error) this.fail("profilesByIds", error);

    const result: Record<
      string,
      { fullName: string; email: string; businessName: string | null }
    > = {};
    for (const row of (data ?? []) as Row[]) {
      result[text(row.id)] = {
        fullName: text(row.full_name),
        email: text(row.email),
        businessName: nullableText(row.business_name),
      };
    }
    return result;
  }

  async adminUpdateUser(
    userId: string,
    patch: {
      fullName?: string;
      businessName?: string | null;
      accountType?: "individual" | "business";
    },
  ): Promise<void> {
    const update: Row = {};
    if (patch.fullName !== undefined) update.full_name = patch.fullName;
    if (patch.businessName !== undefined) update.business_name = patch.businessName;
    if (patch.accountType !== undefined) update.account_type = patch.accountType;
    if (Object.keys(update).length === 0) return;

    const { error } = await this.client
      .from("profiles")
      .update(update)
      .eq("id", userId);

    if (error) this.fail("adminUpdateUser", error);
  }

  async adminListTransactions(
    options: ListOptions,
  ): Promise<
    ListResult<Transaction & { ownerId: string; commissionMinor: number | null }>
  > {
    let query = this.client
      .from("payments")
      .select(
        "id, owner_id, reference, customer_name, description, amount_minor, currency, created_at, status",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status) query = query.eq("status", options.status);
    if (options.search) {
      const search = sanitizePostgrestSearch(options.search);
      if (search) query = query.ilike("reference", `%${search}%`);
    }
    if (options.from) query = query.gte("created_at", options.from);
    if (options.to) query = query.lte("created_at", options.to);

    const { data, error, count } = await query;
    if (error) this.fail("adminListTransactions", error);

    const rows = (data ?? []) as Row[];
    const paymentIds = rows.map((row) => text(row.id));
    const commissions = new Map<string, number>();

    if (paymentIds.length > 0) {
      const { data: commissionRows, error: commissionError } = await this.client
        .from("platform_commissions")
        .select("payment_id, amount_minor")
        .in("payment_id", paymentIds);

      if (commissionError) this.fail("adminListTransactions.commissions", commissionError);
      for (const row of (commissionRows ?? []) as Row[]) {
        commissions.set(text(row.payment_id), number(row.amount_minor));
      }
    }

    return {
      items: rows.map((row) => ({
        ...mapTransaction(row),
        ownerId: text(row.owner_id),
        commissionMinor: commissions.get(text(row.id)) ?? null,
      })),
      total: count ?? 0,
    };
  }

  async adminListPaymentLinks(
    options: AdminListOptions,
  ): Promise<ListResult<PaymentLink & { ownerId: string }>> {
    let query = this.client
      .from("payment_links")
      .select(
        "id, owner_id, code, slug, title, description, amount_minor, currency, status, custom_fields, collect_name, collect_email, collect_phone, expires_at, form_version, created_at, updated_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.ownerId) query = query.eq("owner_id", options.ownerId);
    if (options.status === "expired") {
      query = query.eq("status", "active").lte("expires_at", new Date().toISOString());
    } else if (options.status) {
      query = query.eq("status", options.status);
    }
    if (options.search) {
      const search = sanitizePostgrestSearch(options.search);
      if (search) {
        query = query.or(
          `title.ilike.%${search}%,code.ilike.%${search}%,slug.ilike.%${search}%,description.ilike.%${search}%`,
        );
      }
    }
    if (options.from) query = query.gte("created_at", options.from);
    if (options.to) query = query.lte("created_at", options.to);

    const { data, error, count } = await query;
    if (error) this.fail("adminListPaymentLinks", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        ...mapPaymentLink(row),
        ownerId: text(row.owner_id),
      })),
      total: count ?? 0,
    };
  }

  async adminPaymentLinkStats(
    linkIds: string[],
  ): Promise<Record<string, AdminPaymentLinkStats>> {
    if (linkIds.length === 0) return {};

    const { data, error } = await this.client.rpc("admin_payment_link_stats", {
      p_link_ids: linkIds,
    });

    if (error) {
      if (isMissingRpc(error)) return {};
      this.fail("adminPaymentLinkStats", error);
    }

    const result: Record<string, AdminPaymentLinkStats> = {};
    for (const row of (data ?? []) as Row[]) {
      result[text(row.payment_link_id)] = {
        successfulPayments: number(row.successful_payments),
        pendingPayments: number(row.pending_payments),
        failedPayments: number(row.failed_payments),
        refundedPayments: number(row.refunded_payments),
        collections: mapAdminCollections(row.collected),
        lastPaymentAt: nullableText(row.last_payment_at),
      };
    }
    return result;
  }

  async adminMerchantTotals(
    ownerIds: string[],
  ): Promise<Record<string, AdminMerchantTotals>> {
    const unique = [...new Set(ownerIds.filter(Boolean))];
    if (unique.length === 0) return {};

    const { data, error } = await this.client.rpc("admin_merchant_totals", {
      p_owner_ids: unique,
    });

    if (error) {
      if (isMissingRpc(error)) return {};
      this.fail("adminMerchantTotals", error);
    }

    const result: Record<string, AdminMerchantTotals> = {};
    for (const row of (data ?? []) as Row[]) {
      result[text(row.owner_id)] = {
        ownerId: text(row.owner_id),
        linksCount: number(row.links_count),
        successfulPayments: number(row.successful_payments),
        pendingPayments: number(row.pending_payments),
        failedPayments: number(row.failed_payments),
        refundedPayments: number(row.refunded_payments),
        disputedPayments: number(row.disputed_payments),
        collections: mapAdminCollections(row.collected),
        lastPaymentAt: nullableText(row.last_payment_at),
      };
    }
    return result;
  }

  async adminListProviderEvents(
    options: ListOptions,
  ): Promise<ListResult<ProviderEvent>> {
    let query = this.client
      .from("payment_provider_events")
      .select(
        "id, provider, event_type, provider_event_id, signature_verified, processed_at, processing_error, received_at",
        { count: "exact" },
      )
      .order("received_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.search) {
      const search = sanitizePostgrestSearch(options.search);
      if (search) query = query.ilike("provider_event_id", `%${search}%`);
    }

    const { data, error, count } = await query;
    if (error) this.fail("adminListProviderEvents", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        id: text(row.id),
        provider: text(row.provider),
        eventType: text(row.event_type),
        providerEventId: text(row.provider_event_id),
        signatureVerified: Boolean(row.signature_verified),
        processedAt: nullableText(row.processed_at),
        processingError: nullableText(row.processing_error),
        receivedAt: iso(row.received_at),
      })),
      total: count ?? 0,
    };
  }

  async adminListCommissions(
    options: ListOptions,
  ): Promise<ListResult<Commission>> {
    const { data, error, count } = await this.client
      .from("platform_commissions")
      .select(
        "id, payment_id, owner_id, rate_bps, amount_minor, currency, status, created_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (error) this.fail("adminListCommissions", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        id: text(row.id),
        paymentId: text(row.payment_id),
        ownerId: text(row.owner_id),
        rateBps: number(row.rate_bps),
        amountMinor: number(row.amount_minor),
        currency: text(row.currency),
        status: text(row.status),
        createdAt: iso(row.created_at),
      })),
      total: count ?? 0,
    };
  }

  async adminListPayouts(
    options: AdminListOptions,
  ): Promise<ListResult<Payout & { ownerId: string }>> {
    let query = this.client
      .from("payouts")
      .select(
        "id, owner_id, reference, amount_minor, currency, status, period_start, period_end, metadata, provider, provider_payout_id, created_at, updated_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status) query = query.eq("status", options.status);
    if (options.ownerId) query = query.eq("owner_id", options.ownerId);

    const search = options.search
      ? sanitizePostgrestSearch(options.search)
      : "";
    if (search) {
      const filters = [
        `reference.ilike.%${search}%`,
        `provider_payout_id.ilike.%${search}%`,
      ];
      if (options.ownerIds && options.ownerIds.length > 0) {
        filters.push(`owner_id.in.(${options.ownerIds.join(",")})`);
      }
      query = query.or(filters.join(","));
    } else if (options.ownerIds && options.ownerIds.length > 0) {
      query = query.in("owner_id", options.ownerIds);
    }

    const { data, error, count } = await query;
    if (error) this.fail("adminListPayouts", error);

    const rows = (data ?? []) as Row[];
    const adjustments = await this.settlementAdjustmentsByPayment(rows);

    return {
      items: rows.map((row) => {
        const payout = mapPayout(row);
        const metadata =
          row.metadata && typeof row.metadata === "object"
            ? (row.metadata as Row)
            : {};
        payout.adjustmentsMinor =
          adjustments.get(text(metadata.paymentId)) ?? 0;
        return { ...payout, ownerId: text(row.owner_id) };
      }),
      total: count ?? 0,
    };
  }

  async adminPayoutSummary(
    currency: string,
  ): Promise<AdminPayoutStatusSummary[] | null> {
    const { data, error } = await this.client.rpc("admin_payout_summary", {
      p_currency: currency,
    });

    if (error) {
      if (isMissingRpc(error)) return null;
      this.fail("adminPayoutSummary", error);
    }

    return ((data ?? []) as Row[]).map((row) => ({
      status: text(row.status) as Payout["status"],
      amountMinor: number(row.amount_minor),
      count: number(row.payout_count),
    }));
  }

  async searchProfileIds(search: string): Promise<string[]> {
    const term = sanitizePostgrestSearch(search);
    if (!term) return [];

    const { data, error } = await this.client
      .from("profiles")
      .select("id")
      .or(
        `full_name.ilike.%${term}%,email.ilike.%${term}%,business_name.ilike.%${term}%`,
      )
      .limit(50);

    if (error) this.fail("searchProfileIds", error);
    return ((data ?? []) as Row[]).map((row) => text(row.id));
  }

  async payoutAccountsByOwnerIds(
    ownerIds: string[],
  ): Promise<
    Record<
      string,
      { bankName: string; accountNumber: string; verifiedAccountName: string | null }
    >
  > {
    const unique = [...new Set(ownerIds.filter(Boolean))];
    if (unique.length === 0) return {};

    const { data, error } = await this.client
      .from("payout_accounts")
      .select("owner_id, bank_name, account_number, verified_account_name")
      .in("owner_id", unique);

    if (error) this.fail("payoutAccountsByOwnerIds", error);

    const result: Record<
      string,
      { bankName: string; accountNumber: string; verifiedAccountName: string | null }
    > = {};
    for (const row of (data ?? []) as Row[]) {
      result[text(row.owner_id)] = {
        bankName: text(row.bank_name),
        accountNumber: text(row.account_number),
        verifiedAccountName: nullableText(row.verified_account_name),
      };
    }
    return result;
  }

  async adminListRefunds(options: ListOptions): Promise<ListResult<Refund>> {
    const { data, error, count } = await this.client
      .from("refunds")
      .select(
        "id, payment_id, owner_id, amount_minor, currency, status, reason, provider_refund_id, created_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (error) this.fail("adminListRefunds", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        id: text(row.id),
        paymentId: text(row.payment_id),
        ownerId: text(row.owner_id),
        amountMinor: number(row.amount_minor),
        currency: text(row.currency),
        status: text(row.status),
        reason: nullableText(row.reason),
        providerRefundId: nullableText(row.provider_refund_id),
        createdAt: iso(row.created_at),
      })),
      total: count ?? 0,
    };
  }

  async adminListDisputes(options: ListOptions): Promise<ListResult<Dispute>> {
    const { data, error, count } = await this.client
      .from("disputes")
      .select(
        "id, payment_id, owner_id, status, reason, amount_minor, currency, opened_at, resolved_at",
        { count: "exact" },
      )
      .order("opened_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (error) this.fail("adminListDisputes", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        id: text(row.id),
        paymentId: text(row.payment_id),
        ownerId: text(row.owner_id),
        status: text(row.status),
        reason: nullableText(row.reason),
        amountMinor: number(row.amount_minor),
        currency: text(row.currency),
        openedAt: iso(row.opened_at),
        resolvedAt: nullableText(row.resolved_at),
      })),
      total: count ?? 0,
    };
  }

  async adminUpdateDispute(id: string, status: string): Promise<void> {
    const { error } = await this.client
      .from("disputes")
      .update({
        status,
        resolved_at: ["won", "lost", "closed"].includes(status)
          ? new Date().toISOString()
          : null,
      })
      .eq("id", id);

    if (error) this.fail("adminUpdateDispute", error);
  }

  async adminListCompliance(
    options: ListOptions,
  ): Promise<ListResult<ComplianceRecord>> {
    const { data, error, count } = await this.client
      .from("compliance_records")
      .select(
        "id, owner_id, record_type, status, reference, notes, created_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (error) this.fail("adminListCompliance", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        id: text(row.id),
        ownerId: nullableText(row.owner_id),
        recordType: text(row.record_type),
        status: text(row.status),
        reference: nullableText(row.reference),
        notes: nullableText(row.notes),
        createdAt: iso(row.created_at),
      })),
      total: count ?? 0,
    };
  }

  async adminListAuditLogs(
    options: AdminListOptions,
  ): Promise<ListResult<AuditLog>> {
    let query = this.client
      .from("audit_logs")
      .select(
        "id, actor_id, actor_role, action, resource_type, resource_id, metadata, created_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.action) query = query.eq("action", options.action);
    if (options.actorId) query = query.eq("actor_id", options.actorId);
    if (options.actorRole) query = query.eq("actor_role", options.actorRole);
    if (options.resourceType) query = query.eq("resource_type", options.resourceType);
    if (options.search) {
      const search = sanitizePostgrestSearch(options.search);
      if (search) query = query.ilike("action", `%${search}%`);
    }

    const { data, error, count } = await query;

    if (error) this.fail("adminListAuditLogs", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        id: text(row.id),
        actorId: nullableText(row.actor_id),
        actorRole: text(row.actor_role),
        action: text(row.action),
        resourceType: text(row.resource_type),
        resourceId: nullableText(row.resource_id),
        metadata:
          row.metadata && typeof row.metadata === "object"
            ? (row.metadata as Record<string, unknown>)
            : {},
        createdAt: iso(row.created_at),
      })),
      total: count ?? 0,
    };
  }

  async adminGetPlatformSettings(): Promise<PlatformSettings> {
    const { data, error } = await this.client
      .from("platform_settings")
      .select("commission_rate_bps, default_currency, payouts_enabled, updated_at")
      .eq("id", 1)
      .maybeSingle<Row>();

    if (error) this.fail("adminGetPlatformSettings", error);

    return {
      // No settings row: fall back to the env-configured rate instead of
      // silently accruing 0% commission.
      commissionRateBps: data
        ? number(data.commission_rate_bps)
        : this.commissionRateBpsFallback,
      defaultCurrency: text(data?.default_currency) || "NGN",
      payoutsEnabled: Boolean(data?.payouts_enabled),
      updatedAt: nullableText(data?.updated_at),
    };
  }

  async adminUpdatePlatformSettings(
    patch: Partial<
      Pick<PlatformSettings, "commissionRateBps" | "defaultCurrency" | "payoutsEnabled">
    >,
  ): Promise<PlatformSettings> {
    const current = await this.adminGetPlatformSettings();
    const { data, error } = await this.client
      .from("platform_settings")
      .upsert(
        {
          id: 1,
          commission_rate_bps:
            patch.commissionRateBps ?? current.commissionRateBps,
          default_currency: patch.defaultCurrency ?? current.defaultCurrency,
          payouts_enabled: patch.payoutsEnabled ?? current.payoutsEnabled,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" },
      )
      .select("commission_rate_bps, default_currency, payouts_enabled, updated_at")
      .maybeSingle<Row>();

    if (error) this.fail("adminUpdatePlatformSettings", error);

    return {
      commissionRateBps: number(data?.commission_rate_bps),
      defaultCurrency: text(data?.default_currency),
      payoutsEnabled: Boolean(data?.payouts_enabled),
      updatedAt: nullableText(data?.updated_at),
    };
  }

  async adminCreateRefund(input: {
    paymentId: string;
    ownerId: string;
    amountMinor: number;
    currency: string;
    reason: string | null;
    actorId: string | null;
    providerRefundId?: string | null;
    providerRefundReference?: string | null;
    status?: string;
  }): Promise<string> {
    const { data, error } = await this.client
      .from("refunds")
      .insert({
        payment_id: input.paymentId,
        owner_id: input.ownerId,
        amount_minor: input.amountMinor,
        currency: input.currency,
        status: input.status ?? "pending",
        reason: input.reason,
        provider_refund_id: input.providerRefundId ?? null,
        provider_refund_reference: input.providerRefundReference ?? null,
        created_by: input.actorId,
      })
      .select("id")
      .single<{ id: string }>();

    if (error) {
      if (error.code === "23505") {
        throw ApiError.conflict("A refund is already in progress for this payment.");
      }
      this.fail("adminCreateRefund", error);
    }

    return data.id;
  }

  async adminUpdateRefund(
    id: string,
    patch: {
      providerRefundId?: string | null;
      providerRefundReference?: string | null;
      status?: string;
    },
  ): Promise<void> {
    const update: Row = { updated_at: new Date().toISOString() };
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.providerRefundId !== undefined) {
      update.provider_refund_id = patch.providerRefundId;
    }
    if (patch.providerRefundReference !== undefined) {
      update.provider_refund_reference = patch.providerRefundReference;
    }

    const { error } = await this.client
      .from("refunds")
      .update(update)
      .eq("id", id);

    if (error) this.fail("adminUpdateRefund", error);
  }

  async sumRefundsForPayment(
    paymentId: string,
    statuses: string[] = ["pending", "succeeded"],
  ): Promise<number> {
    const { data, error } = await this.client
      .from("refunds")
      .select("amount_minor, status")
      .eq("payment_id", paymentId)
      .in("status", statuses);

    if (error) this.fail("sumRefundsForPayment", error);

    return ((data ?? []) as Row[]).reduce(
      (sum, row) => sum + number(row.amount_minor),
      0,
    );
  }

  async listRefundsForPayment(
    paymentId: string,
    statuses: string[] = ["pending", "succeeded"],
  ): Promise<StoredRefund[]> {
    const { data, error } = await this.client
      .from("refunds")
      .select(
        "id, payment_id, owner_id, amount_minor, currency, status, reason, provider_refund_id, provider_refund_reference, created_at",
      )
      .eq("payment_id", paymentId)
      .in("status", statuses)
      .order("created_at", { ascending: true });

    if (error) this.fail("listRefundsForPayment", error);
    return ((data ?? []) as Row[]).map(mapStoredRefund);
  }
}

function mapProfile(row: Row): AccountProfile {
  return {
    id: text(row.id),
    fullName: text(row.full_name),
    email: text(row.email),
    phone: text(row.phone),
    accountType: text(row.account_type) === "business" ? "business" : "individual",
    businessName: nullableText(row.business_name),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapAdminCollections(value: unknown): AdminCurrencyCollection[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((entry): entry is Row => Boolean(entry) && typeof entry === "object")
    .map((entry) => ({
      currency: text(entry.currency).toUpperCase(),
      grossMinor: number(entry.grossMinor),
      refundedMinor: number(entry.refundedMinor),
      netMinor: number(entry.netMinor),
    }))
    .filter((entry) => entry.currency.length > 0);
}

function mapPaymentLink(row: Row): PaymentLink {
  const expiresAt = nullableText(row.expires_at);
  return {
    id: text(row.id),
    code: text(row.code),
    slug: nullableText(row.slug),
    title: text(row.title),
    description: nullableText(row.description),
    amountMinor: number(row.amount_minor),
    currency: text(row.currency),
    status: mapPaymentLinkStatus(row.status, expiresAt),
    customFields: mapCustomFields(row.custom_fields),
    collectName: row.collect_name === undefined ? true : Boolean(row.collect_name),
    collectEmail: row.collect_email === undefined ? true : Boolean(row.collect_email),
    collectPhone: Boolean(row.collect_phone),
    expiresAt,
    formVersion: number(row.form_version) || 1,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapTransaction(
  row: Row,
  merchantAmountMinor: number | null = null,
): Transaction {
  return {
    id: text(row.id),
    reference: text(row.reference),
    customerName: text(row.customer_name) || "Guest customer",
    description: text(row.description),
    amountMinor: number(row.amount_minor),
    merchantAmountMinor,
    currency: text(row.currency),
    createdAt: iso(row.created_at),
    status: mapPaymentStatus(row.status),
  };
}

function mapPayout(row: Row): Payout {
  const metadata =
    row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? (row.metadata as Row)
      : {};

  return {
    id: text(row.id),
    reference: text(row.reference),
    amountMinor: number(row.amount_minor),
    currency: text(row.currency),
    status: text(row.status) as Payout["status"],
    periodStart: nullableText(row.period_start),
    periodEnd: nullableText(row.period_end),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    provider: nullableText(row.provider),
    providerPayoutId: nullableText(row.provider_payout_id),
    settlementReference: nullableText(metadata.settlementReference),
    settledAt: nullableText(metadata.settledAt),
    destinationBankName: nullableText(metadata.destinationBankName),
    destinationAccountNumber: nullableText(metadata.destinationAccountNumber),
    destinationAccountName: nullableText(metadata.destinationAccountName),
  };
}

const PAYOUT_COLUMNS =
  "id, owner_id, reference, amount_minor, currency, status, period_start, period_end, metadata, provider, provider_payout_id, created_at, updated_at";

function mapCustomFieldResponses(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const responses = (value as Row).customFields;
  if (!responses || typeof responses !== "object" || Array.isArray(responses)) {
    return {};
  }

  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(responses)) {
    if (typeof entry === "string") result[key] = entry;
  }
  return result;
}

function mapCheckoutUpload(row: Row): CheckoutUploadRecord {
  return {
    id: text(row.id),
    ownerId: text(row.owner_id),
    paymentLinkId: text(row.payment_link_id),
    submissionId: nullableText(row.submission_id),
    paymentId: nullableText(row.payment_id),
    fieldId: text(row.field_id),
    storagePath: text(row.storage_path),
    originalName: text(row.original_name),
    contentType: text(row.content_type),
    sizeBytes: number(row.size_bytes),
    status: ["pending", "verified", "rejected"].includes(text(row.status))
      ? (text(row.status) as CheckoutUploadRecord["status"])
      : "pending",
    checksumSha256: nullableText(row.checksum_sha256),
    createdAt: iso(row.created_at),
    verifiedAt: nullableText(row.verified_at),
    expiresAt: iso(row.expires_at),
  };
}

function mapUploadSummary(row: Row): CheckoutUploadSummary {
  return {
    id: text(row.id),
    fieldId: text(row.field_id),
    originalName: text(row.original_name),
    contentType: text(row.content_type),
    sizeBytes: number(row.size_bytes),
    createdAt: iso(row.created_at),
  };
}

function mapFieldSnapshot(value: unknown): PaymentLinkField[] {
  return mapCustomFields(value);
}

function mapRawSubmissionAnswers(
  value: unknown,
): Record<string, string | string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, string | string[]> = {};
  for (const [key, entry] of Object.entries(value as Row)) {
    if (typeof entry === "string") result[key] = entry;
    else if (Array.isArray(entry)) {
      result[key] = entry.filter(
        (item): item is string => typeof item === "string",
      );
    }
  }
  return result;
}

function mapSubmissionAnswers(
  value: unknown,
  fields: PaymentLinkField[],
): CheckoutSubmissionAnswer[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return fields.map((field) => ({
      fieldId: field.id,
      label: field.label,
      type: field.type,
      value: null,
    }));
  }

  const answers = value as Row;
  return fields.map((field) => {
    const raw = answers[field.id];
    let answer: string | string[] | null = null;
    if (typeof raw === "string") answer = raw;
    else if (Array.isArray(raw)) {
      answer = raw.filter((entry): entry is string => typeof entry === "string");
    }
    return {
      fieldId: field.id,
      label: field.label,
      type: field.type,
      value: answer,
    };
  });
}

function mapStoredPayment(row: Row): StoredPayment {
  return {
    id: text(row.id),
    ownerId: text(row.owner_id),
    paymentLinkId: nullableText(row.payment_link_id),
    customerId: nullableText(row.customer_id),
    reference: text(row.reference),
    provider: text(row.provider),
    providerPaymentId: nullableText(row.provider_payment_id),
    providerStatus: nullableText(row.provider_status),
    checkoutUrl: nullableText(row.provider_checkout_url),
    amountMinor: number(row.amount_minor),
    currency: text(row.currency),
    baseAmountMinor:
      row.base_amount_minor === null || row.base_amount_minor === undefined
        ? null
        : number(row.base_amount_minor),
    baseCurrency: nullableText(row.base_currency),
    fxQuoteId: nullableText(row.fx_quote_id),
    fxRate:
      row.fx_rate === null || row.fx_rate === undefined ? null : number(row.fx_rate),
    fxRateSource: nullableText(row.fx_rate_source),
    fxRateAt: nullableText(row.fx_rate_at),
    paymentMethod: nullableText(row.payment_method),
    status: mapPaymentStatus(row.status),
    netAmountMinor:
      row.net_amount_minor === null || row.net_amount_minor === undefined
        ? null
        : number(row.net_amount_minor),
    providerChargedMinor:
      row.provider_charged_minor === null ||
      row.provider_charged_minor === undefined
        ? null
        : number(row.provider_charged_minor),
    providerFeeMinor:
      row.provider_fee_minor === null || row.provider_fee_minor === undefined
        ? null
        : number(row.provider_fee_minor),
    commissionRateBps:
      row.commission_rate_bps === null || row.commission_rate_bps === undefined
        ? null
        : number(row.commission_rate_bps),
    customerName: nullableText(row.customer_name),
    customerEmail: nullableText(row.customer_email),
    customerPhone: nullableText(row.customer_phone),
    description: text(row.description),
    idempotencyKey: nullableText(row.idempotency_key),
    verifiedAt: nullableText(row.verified_at),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapStoredRefund(row: Row): StoredRefund {
  return {
    id: text(row.id),
    paymentId: text(row.payment_id),
    ownerId: text(row.owner_id),
    amountMinor: number(row.amount_minor),
    currency: text(row.currency),
    status: text(row.status),
    reason: nullableText(row.reason),
    providerRefundId: nullableText(row.provider_refund_id),
    providerRefundReference: nullableText(row.provider_refund_reference),
    createdAt: iso(row.created_at),
  };
}

function mapFxQuote(row: Row): FxQuoteRecord {
  return {
    id: text(row.id),
    ownerId: text(row.owner_id),
    paymentLinkId: text(row.payment_link_id),
    baseCurrency: text(row.base_currency),
    baseAmountMinor: number(row.base_amount_minor),
    currency: text(row.quote_currency),
    rate: number(row.rate),
    markupBps: number(row.markup_bps),
    convertedAmountMinor: number(row.converted_amount_minor),
    source: text(row.source),
    sourceTimestamp: iso(row.source_timestamp),
    createdAt: iso(row.created_at),
    expiresAt: iso(row.expires_at),
    consumedPaymentId: nullableText(row.consumed_payment_id),
    minimumMinor: null,
  };
}

function mapExchangeRateSnapshot(row: Row): StoredExchangeRateSnapshot {
  const rates: Record<string, number> = {};
  if (row.rates && typeof row.rates === "object" && !Array.isArray(row.rates)) {
    for (const [currency, value] of Object.entries(row.rates as Row)) {
      const parsed = number(value);
      if (parsed > 0) rates[currency] = parsed;
    }
  }

  return {
    id: text(row.id),
    provider: text(row.provider),
    baseCurrency: text(row.base_currency),
    rates,
    sourceTimestamp: iso(row.source_timestamp),
    nextUpdateAt: nullableText(row.next_update_at),
    fetchedAt: iso(row.fetched_at),
  };
}
