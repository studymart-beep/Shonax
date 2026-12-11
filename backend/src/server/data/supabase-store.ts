import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Role } from "../../auth/roles.js";
import type {
  AccountProfile,
  AccountSettings,
  AdminOverview,
  AdminUser,
  AuditLog,
  Commission,
  ComplianceRecord,
  Customer,
  DashboardOverview,
  Dispute,
  PaymentLink,
  PaymentLinkField,
  PaymentStatus,
  Payout,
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
import type {
  AuditInput,
  CreatePaymentInput,
  CustomerInput,
  DataStore,
  ListOptions,
  ListResult,
  PaymentLinkInput,
  PaymentLinkUpdate,
  ProviderEventInput,
  ProviderEventRecord,
  PublicPaymentLinkRecord,
  ReportRange,
  StoredPayment,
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

function mapPaymentStatus(value: unknown): PaymentStatus {
  const status = text(value);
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

function mapPaymentLinkStatus(
  status: unknown,
  expiresAt: string | null,
): PaymentLink["status"] {
  if (text(status) === "disabled") return "disabled";
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) return "expired";
  return "active";
}

function mapCustomFields(value: unknown): PaymentLinkField[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is Row => Boolean(entry) && typeof entry === "object")
    .map((entry, index) => ({
      id: text(entry.id) || `field-${index + 1}`,
      label: text(entry.label),
      type: ["text", "email", "tel"].includes(text(entry.type))
        ? (text(entry.type) as PaymentLinkField["type"])
        : "text",
      required: Boolean(entry.required),
    }))
    .filter((field) => field.label.length > 0);
}

export class SupabaseDataStore implements DataStore {
  private readonly client: SupabaseClient;

  constructor(
    config: AppConfig,
    private readonly logger: Logger,
  ) {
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
      "The database could not complete this request. No changes were made.",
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
      .select("payout_currency, timezone, notifications_enabled, updated_at")
      .eq("owner_id", userId)
      .maybeSingle<Row>();

    if (error) this.fail("getAccountSettings", error);

    return data
      ? {
          payoutCurrency: text(data.payout_currency),
          timezone: text(data.timezone),
          notificationsEnabled: Boolean(data.notifications_enabled),
          updatedAt: nullableText(data.updated_at),
        }
      : {
          payoutCurrency: "USD",
          timezone: "UTC",
          notificationsEnabled: true,
          updatedAt: null,
        };
  }

  async updateAccountSettings(
    userId: string,
    patch: Partial<
      Pick<AccountSettings, "payoutCurrency" | "timezone" | "notificationsEnabled">
    >,
  ): Promise<AccountSettings> {
    const current = await this.getAccountSettings(userId);

    const { data, error } = await this.client
      .from("account_settings")
      .upsert(
        {
          owner_id: userId,
          payout_currency: patch.payoutCurrency ?? current.payoutCurrency,
          timezone: patch.timezone ?? current.timezone,
          notifications_enabled:
            patch.notificationsEnabled ?? current.notificationsEnabled,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "owner_id" },
      )
      .select("payout_currency, timezone, notifications_enabled, updated_at")
      .maybeSingle<Row>();

    if (error) this.fail("updateAccountSettings", error);

    return {
      payoutCurrency: text(data?.payout_currency ?? current.payoutCurrency),
      timezone: text(data?.timezone ?? current.timezone),
      notificationsEnabled:
        data?.notifications_enabled === undefined
          ? current.notificationsEnabled
          : Boolean(data.notifications_enabled),
      updatedAt: nullableText(data?.updated_at) ?? new Date().toISOString(),
    };
  }

  async getDashboardOverview(
    ownerId: string,
    currency: string,
    _range: RevenueRange,
  ): Promise<DashboardOverview> {
    const [summaryResult, daily, weekly, monthly, transactions] = await Promise.all([
      this.client.rpc("get_owner_dashboard_summary", {
        p_owner_id: ownerId,
        p_currency: currency,
      }),
      this.revenueSeries(ownerId, currency, "daily"),
      this.revenueSeries(ownerId, currency, "weekly"),
      this.revenueSeries(ownerId, currency, "monthly"),
      this.listTransactions(ownerId, { limit: 5, offset: 0 }),
    ]);

    if (summaryResult.error) this.fail("getDashboardOverview.summary", summaryResult.error);

    const raw = (summaryResult.data ?? {}) as Row;
    const series: RevenueSeries = { daily, weekly, monthly };

    return {
      summary: {
        currency: text(raw.currency) || currency,
        revenueMinor: number(raw.revenueMinor ?? raw.revenue_minor),
        successfulCount: number(raw.successfulCount ?? raw.successful_count),
        pendingCount: number(raw.pendingCount ?? raw.pending_count),
        failedCount: number(raw.failedCount ?? raw.failed_count),
        activeLinkCount: number(raw.activeLinkCount ?? raw.active_link_count),
      },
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
        "id, code, title, description, amount_minor, currency, status, custom_fields, expires_at, created_at, updated_at",
        { count: "exact" },
      )
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status) query = query.eq("status", options.status);
    if (options.search) query = query.ilike("title", `%${options.search}%`);

    const { data, error, count } = await query;
    if (error) this.fail("listPaymentLinks", error);

    return {
      items: ((data ?? []) as Row[]).map(mapPaymentLink),
      total: count ?? 0,
    };
  }

  async getPaymentLink(ownerId: string, id: string): Promise<PaymentLink | null> {
    const { data, error } = await this.client
      .from("payment_links")
      .select(
        "id, code, title, description, amount_minor, currency, status, custom_fields, expires_at, created_at, updated_at",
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
    const { data, error } = await this.client
      .from("payment_links")
      .insert({
        owner_id: ownerId,
        code: input.code,
        title: input.title,
        description: input.description,
        amount_minor: input.amountMinor,
        currency: input.currency,
        status: input.status,
        custom_fields: input.customFields,
        expires_at: input.expiresAt,
      })
      .select(
        "id, code, title, description, amount_minor, currency, status, custom_fields, expires_at, created_at, updated_at",
      )
      .single<Row>();

    if (error) {
      if (error.code === "23505") {
        throw ApiError.conflict("A payment link with this code already exists.");
      }
      this.fail("createPaymentLink", error);
    }

    return mapPaymentLink(data);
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
    if (patch.customFields !== undefined) update.custom_fields = patch.customFields;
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
        "id, code, title, description, amount_minor, currency, status, custom_fields, expires_at, created_at, updated_at",
      )
      .maybeSingle<Row>();

    if (error) this.fail("updatePaymentLink", error);
    return data ? mapPaymentLink(data) : null;
  }

  async deletePaymentLink(ownerId: string, id: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("payment_links")
      .update({ status: "disabled" })
      .eq("owner_id", ownerId)
      .eq("id", id)
      .select("id")
      .maybeSingle<Row>();

    if (error) this.fail("deletePaymentLink", error);
    return Boolean(data);
  }

  async getPublicPaymentLink(code: string): Promise<PublicPaymentLinkRecord | null> {
    const { data, error } = await this.client
      .from("payment_links")
      .select(
        "id, owner_id, code, title, description, amount_minor, currency, status, custom_fields, expires_at, created_at, updated_at",
      )
      .eq("code", code)
      .maybeSingle<Row>();

    if (error) this.fail("getPublicPaymentLink", error);
    if (!data) return null;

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

  async listTransactions(
    ownerId: string,
    options: ListOptions,
  ): Promise<ListResult<Transaction>> {
    let query = this.client
      .from("payments")
      .select(
        "id, reference, customer_name, description, amount_minor, currency, created_at, status",
        { count: "exact" },
      )
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status) query = query.eq("status", options.status);
    if (options.search) query = query.ilike("reference", `%${options.search}%`);
    if (options.from) query = query.gte("created_at", options.from);
    if (options.to) query = query.lte("created_at", options.to);

    const { data, error, count } = await query;
    if (error) this.fail("listTransactions", error);

    return {
      items: ((data ?? []) as Row[]).map(mapTransaction),
      total: count ?? 0,
    };
  }

  async getTransaction(ownerId: string, id: string): Promise<Transaction | null> {
    const { data, error } = await this.client
      .from("payments")
      .select(
        "id, reference, customer_name, description, amount_minor, currency, created_at, status",
      )
      .eq("owner_id", ownerId)
      .eq("id", id)
      .maybeSingle<Row>();

    if (error) this.fail("getTransaction", error);
    return data ? mapTransaction(data) : null;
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
      query = query.or(
        `name.ilike.%${options.search}%,email.ilike.%${options.search}%`,
      );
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

  async listPayouts(
    ownerId: string,
    options: ListOptions,
  ): Promise<ListResult<Payout>> {
    let query = this.client
      .from("payouts")
      .select(
        "id, reference, amount_minor, currency, status, period_start, period_end, created_at, updated_at",
        { count: "exact" },
      )
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status) query = query.eq("status", options.status);

    const { data, error, count } = await query;
    if (error) this.fail("listPayouts", error);

    return {
      items: ((data ?? []) as Row[]).map(mapPayout),
      total: count ?? 0,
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
        status: input.status,
        customer_name: input.customerName,
        customer_email: input.customerEmail,
        customer_phone: input.customerPhone,
        description: input.description,
        idempotency_key: input.idempotencyKey,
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
  }): Promise<void> {
    const { error } = await this.client
      .from("payments")
      .update({
        status: input.status,
        provider_payment_id: input.providerPaymentId,
        provider_status: input.providerStatus,
        verified_at:
          input.status === "successful" ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.paymentId);

    if (error) this.fail("markPaymentVerified", error);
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
          .select("id")
          .eq("provider", input.provider)
          .eq("provider_event_id", input.providerEventId)
          .maybeSingle<{ id: string }>();

        if (findError) this.fail("recordProviderEvent.find", findError);
        return { id: existing?.id ?? "", duplicate: true };
      }
      this.fail("recordProviderEvent", error);
    }

    return { id: data.id, duplicate: false };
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
      // Audit failures are logged but never hide the result of a safe read.
      this.logger.error({ err: error }, "Audit log write failed");
    }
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
      query = query.or(
        `full_name.ilike.%${options.search}%,email.ilike.%${options.search}%,business_name.ilike.%${options.search}%`,
      );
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
  ): Promise<ListResult<Transaction & { ownerId: string }>> {
    let query = this.client
      .from("payments")
      .select(
        "id, owner_id, reference, customer_name, description, amount_minor, currency, created_at, status",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status) query = query.eq("status", options.status);
    if (options.search) query = query.ilike("reference", `%${options.search}%`);
    if (options.from) query = query.gte("created_at", options.from);
    if (options.to) query = query.lte("created_at", options.to);

    const { data, error, count } = await query;
    if (error) this.fail("adminListTransactions", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        ...mapTransaction(row),
        ownerId: text(row.owner_id),
      })),
      total: count ?? 0,
    };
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
      query = query.ilike("provider_event_id", `%${options.search}%`);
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
    options: ListOptions,
  ): Promise<ListResult<Payout & { ownerId: string }>> {
    let query = this.client
      .from("payouts")
      .select(
        "id, owner_id, reference, amount_minor, currency, status, period_start, period_end, created_at, updated_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

    if (options.status) query = query.eq("status", options.status);

    const { data, error, count } = await query;
    if (error) this.fail("adminListPayouts", error);

    return {
      items: ((data ?? []) as Row[]).map((row) => ({
        ...mapPayout(row),
        ownerId: text(row.owner_id),
      })),
      total: count ?? 0,
    };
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

  async adminListAuditLogs(options: ListOptions): Promise<ListResult<AuditLog>> {
    const { data, error, count } = await this.client
      .from("audit_logs")
      .select(
        "id, actor_id, actor_role, action, resource_type, resource_id, metadata, created_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(options.offset, options.offset + options.limit - 1);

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
      commissionRateBps: number(data?.commission_rate_bps),
      defaultCurrency: text(data?.default_currency) || "USD",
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
    actorId: string;
    providerRefundId?: string | null;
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

function mapPaymentLink(row: Row): PaymentLink {
  const expiresAt = nullableText(row.expires_at);
  return {
    id: text(row.id),
    code: text(row.code),
    title: text(row.title),
    description: nullableText(row.description),
    amountMinor: number(row.amount_minor),
    currency: text(row.currency),
    status: mapPaymentLinkStatus(row.status, expiresAt),
    customFields: mapCustomFields(row.custom_fields),
    expiresAt,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapTransaction(row: Row): Transaction {
  return {
    id: text(row.id),
    reference: text(row.reference),
    customerName: text(row.customer_name) || "Guest customer",
    description: text(row.description),
    amountMinor: number(row.amount_minor),
    currency: text(row.currency),
    createdAt: iso(row.created_at),
    status: mapPaymentStatus(row.status),
  };
}

function mapPayout(row: Row): Payout {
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
  };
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
    status: mapPaymentStatus(row.status),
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
