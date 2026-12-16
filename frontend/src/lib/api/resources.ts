import type {
  AccountProfile,
  CheckoutSubmission,
  AccountSettings,
  CurrencyCatalog,
  Customer,
  DashboardOverview,
  DashboardSummary,
  LinkPayment,
  MfaRecoveryCodesResponse,
  MfaRecoveryResponse,
  MfaStatus,
  NotificationList,
  PaymentLink,
  PaymentLinkAuditEntry,
  PaymentLinkField,
  PaymentLinkOverview,
  PaymentLinkStats,
  PaymentLinkSummary,
  PaymentLinkWithStats,
  MerchantPayout,
  PayoutStatusTotal,
  PayoutAccountResponse,
  PayoutBanksResponse,
  PublicPaymentLink,
  PublicPaymentStatus,
  MerchantReportSummary,
  Transaction,
} from "@shonax/backend/contracts";
import { cacheLife, cacheTag } from "next/cache";
import {
  serverApiFetch,
  serverPublicApiFetch,
  type ApiResult,
} from "./client";
import { CACHE_TAGS, paymentLinkTag } from "@/lib/cache-tags";

export type PaymentLinkInput = {
  title: string;
  description: string | null;
  amountMinor: number;
  currency: string;
  status?: "active" | "disabled";
  customFields?: PaymentLinkField[];
  collectName?: boolean;
  collectEmail?: boolean;
  collectPhone?: boolean;
  expiresAt?: string | null;
};

export type PaymentLinkUpdateInput = Partial<PaymentLinkInput> & {
  confirmHistoricalImpact?: boolean;
};

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const value = search.toString();
  return value ? `?${value}` : "";
}

export async function listPaymentLinks(
  options: {
    limit?: number;
    offset?: number;
    status?: string;
    search?: string;
    from?: string;
    to?: string;
  } = {},
): Promise<ApiResult<PaymentLinkWithStats[]>> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.paymentLinks);

  return await serverApiFetch(
    `/api/v1/payment-links${query({
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
      status: options.status,
      search: options.search,
      from: options.from,
      to: options.to,
    })}`,
  );
}

export async function getPaymentLinksSummary(): Promise<
  ApiResult<PaymentLinkSummary>
> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.paymentLinks);
  cacheTag(CACHE_TAGS.payments);

  return await serverApiFetch("/api/v1/payment-links/summary");
}

export async function getPaymentLink(
  id: string,
): Promise<ApiResult<PaymentLink>> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.paymentLinks);
  cacheTag(paymentLinkTag(id));

  return await serverApiFetch(
    `/api/v1/payment-links/${encodeURIComponent(id)}`,
  );
}

/**
 * One request for the whole details page (link, stats, payments, audit and
 * submissions). The API verifies ownership once instead of once per panel.
 */
export async function getPaymentLinkOverview(
  id: string,
): Promise<ApiResult<PaymentLinkOverview>> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.payments);
  cacheTag(paymentLinkTag(id));

  return await serverApiFetch(
    `/api/v1/payment-links/${encodeURIComponent(id)}/overview`,
  );
}

export async function getPaymentLinkStats(
  id: string,
): Promise<
  ApiResult<PaymentLinkStats & { status: string; expiresAt: string | null }>
> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.payments);
  cacheTag(paymentLinkTag(id));

  return await serverApiFetch(
    `/api/v1/payment-links/${encodeURIComponent(id)}/stats`,
  );
}

export async function listPaymentLinkPayments(
  id: string,
  options: { limit?: number; offset?: number; status?: string } = {},
): Promise<ApiResult<LinkPayment[]>> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.payments);
  cacheTag(paymentLinkTag(id));

  return await serverApiFetch(
    `/api/v1/payment-links/${encodeURIComponent(id)}/payments${query({
      limit: options.limit ?? 25,
      offset: options.offset ?? 0,
      status: options.status,
    })}`,
  );
}

export async function getPaymentLinkAudit(
  id: string,
): Promise<ApiResult<PaymentLinkAuditEntry[]>> {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  cacheTag(paymentLinkTag(id));

  return await serverApiFetch(
    `/api/v1/payment-links/${encodeURIComponent(id)}/audit`,
  );
}

export function createPaymentLink(
  body: PaymentLinkInput,
): Promise<ApiResult<PaymentLink>> {
  return serverApiFetch("/api/v1/payment-links", { method: "POST", body });
}

export function updatePaymentLink(
  id: string,
  body: PaymentLinkUpdateInput,
): Promise<ApiResult<PaymentLink>> {
  return serverApiFetch(`/api/v1/payment-links/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body,
  });
}

export async function disablePaymentLink(id: string): Promise<ApiResult<{ id: string; status: string }>> {
  return serverApiFetch(`/api/v1/payment-links/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/**
 * Permanently removes a link with no payment history. Links with payments are
 * refused by the backend so financial records are never destroyed.
 */
export async function deletePaymentLink(
  id: string,
): Promise<ApiResult<{ id: string; deleted: boolean; storageObjectsRemoved: number }>> {
  return serverApiFetch(
    `/api/v1/payment-links/${encodeURIComponent(id)}/permanent`,
    { method: "DELETE" },
  );
}

export async function listPaymentLinkSubmissions(
  id: string,
): Promise<ApiResult<CheckoutSubmission[]>> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(paymentLinkTag(id));

  return await serverApiFetch(
    `/api/v1/payment-links/${encodeURIComponent(id)}/submissions`,
  );
}

export function reopenPaymentLink(
  id: string,
  body: { expiresAt?: string | null } = {},
): Promise<ApiResult<PaymentLink>> {
  return serverApiFetch(`/api/v1/payment-links/${encodeURIComponent(id)}/reopen`, {
    method: "POST",
    body,
  });
}

export function getPaymentLinkFileDownload(
  id: string,
  fileId: string,
): Promise<ApiResult<{ url: string; fileName: string; contentType: string; sizeBytes: number; expiresInSeconds: number }>> {
  return serverApiFetch(
    `/api/v1/payment-links/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}/download`,
  );
}

export function getPublicPaymentLink(
  code: string,
): Promise<ApiResult<PublicPaymentLink>> {
  return serverPublicApiFetch(
    `/api/v1/public/payment-links/${encodeURIComponent(code)}`,
  );
}

/** Branded `/p/<slug>` alias; checkout still uses the returned link code. */
export function getPublicPaymentLinkBySlug(
  slug: string,
): Promise<ApiResult<PublicPaymentLink>> {
  return serverPublicApiFetch(
    `/api/v1/public/payment-links/by-slug/${encodeURIComponent(slug)}`,
  );
}

export async function getPublicCurrencyCatalog(): Promise<
  ApiResult<CurrencyCatalog>
> {
  // Public catalog shared by every visitor. A short lifetime still removes
  // duplicate lookups within a navigation and rapid repeats, while checkout
  // availability cannot drift far from the backend's real configuration.
  "use cache";
  cacheLife("minutes");

  return await serverPublicApiFetch("/api/v1/public/currencies");
}

export function getPublicPaymentStatus(
  reference: string,
): Promise<ApiResult<PublicPaymentStatus>> {
  return serverPublicApiFetch(
    `/api/v1/public/payments/${encodeURIComponent(reference)}`,
  );
}

export function verifyPublicPayment(
  reference: string,
): Promise<ApiResult<PublicPaymentStatus>> {
  return serverPublicApiFetch(
    `/api/v1/public/payments/${encodeURIComponent(reference)}/verify`,
    { method: "POST", body: {} },
  );
}

export async function listTransactions(
  options: { limit?: number; offset?: number; status?: string } = {},
): Promise<ApiResult<Transaction[]>> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.payments);

  return await serverApiFetch(
    `/api/v1/transactions${query({
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
      status: options.status,
    })}`,
  );
}

export async function listCustomers(
  options: { limit?: number; offset?: number; search?: string } = {},
): Promise<ApiResult<Customer[]>> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.payments);

  return await serverApiFetch(
    `/api/v1/customers${query({
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
      search: options.search,
    })}`,
  );
}

export async function listPayouts(
  options: { limit?: number; offset?: number; status?: string } = {},
): Promise<ApiResult<MerchantPayout[]>> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.payments);

  return await serverApiFetch(
    `/api/v1/payouts${query({
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
      status: options.status,
    })}`,
  );
}

/** Exact payout totals from the settlement ledger, per currency/status. */
export async function getPayoutSummary(): Promise<
  ApiResult<{ totals: PayoutStatusTotal[] | null }>
> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.payments);

  return await serverApiFetch("/api/v1/payouts/summary");
}

export async function getReportSummary(input: {
  from: string;
  to: string;
  currency?: string;
}): Promise<ApiResult<MerchantReportSummary>> {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  cacheTag(CACHE_TAGS.payments);

  return await serverApiFetch(
    `/api/v1/reports/summary${query({
      from: input.from,
      to: input.to,
      currency: input.currency,
    })}`,
  );
}

export async function getAccountProfile(): Promise<ApiResult<AccountProfile>> {
  "use cache: private";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag(CACHE_TAGS.profile);

  return await serverApiFetch("/api/v1/account/profile");
}

export function getAccountSettings(): Promise<ApiResult<AccountSettings>> {
  return serverApiFetch("/api/v1/account/settings");
}

export type AccountSettingsUpdate = Partial<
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
};

export function updateAccountSettings(
  body: AccountSettingsUpdate,
): Promise<ApiResult<AccountSettings>> {
  return serverApiFetch("/api/v1/account/settings", {
    method: "PATCH",
    body,
  });
}

export async function listNotifications(
  options: { limit?: number; offset?: number } = {},
): Promise<ApiResult<NotificationList>> {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  cacheTag(CACHE_TAGS.notifications);

  const params = new URLSearchParams();
  if (options.limit !== undefined) params.set("limit", String(options.limit));
  if (options.offset !== undefined) params.set("offset", String(options.offset));
  const query = params.toString();
  return await serverApiFetch(
    `/api/v1/account/notifications${query ? `?${query}` : ""}`,
  );
}

export function markNotificationRead(
  id: string,
): Promise<ApiResult<{ read: boolean }>> {
  return serverApiFetch(
    `/api/v1/account/notifications/${encodeURIComponent(id)}/read`,
    { method: "POST" },
  );
}

export function markAllNotificationsRead(): Promise<
  ApiResult<{ updated: number }>
> {
  return serverApiFetch("/api/v1/account/notifications/read-all", {
    method: "POST",
  });
}

export async function getMfaStatus(): Promise<ApiResult<MfaStatus>> {
  "use cache: private";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag(CACHE_TAGS.mfa);

  return await serverApiFetch("/api/v1/account/mfa/status");
}

export function completeMfaEnrollment(): Promise<
  ApiResult<{ enabled: boolean }>
> {
  return serverApiFetch("/api/v1/account/mfa/enrollment-complete", {
    method: "POST",
  });
}

export function generateMfaRecoveryCodes(): Promise<
  ApiResult<MfaRecoveryCodesResponse>
> {
  return serverApiFetch("/api/v1/account/mfa/recovery-codes", {
    method: "POST",
  });
}

export function recoverMfaWithCode(
  code: string,
): Promise<ApiResult<MfaRecoveryResponse>> {
  return serverApiFetch("/api/v1/account/mfa/recover", {
    method: "POST",
    body: { code },
  });
}

export function disableMfa(): Promise<ApiResult<{ disabled: boolean }>> {
  return serverApiFetch("/api/v1/account/mfa/disable", { method: "POST" });
}

export async function getPayoutAccount(): Promise<
  ApiResult<PayoutAccountResponse>
> {
  "use cache: private";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag(CACHE_TAGS.payoutAccount);

  return await serverApiFetch("/api/v1/account/payout-account");
}

export function savePayoutAccount(body: {
  bankName: string;
  accountNumber: string;
  confirmChange?: boolean;
}): Promise<ApiResult<PayoutAccountResponse>> {
  return serverApiFetch("/api/v1/account/payout-account", {
    method: "POST",
    body,
  });
}

/** Settlement banks supported by the provider, for the payout form. */
export function getSettlementBanks(): Promise<
  ApiResult<PayoutBanksResponse>
> {
  return serverApiFetch("/api/v1/account/payout-account/banks");
}

export function getDashboardOverview(): Promise<ApiResult<DashboardOverview>> {
  return serverApiFetch("/api/v1/dashboard");
}

export async function getDashboardSummary(): Promise<
  ApiResult<DashboardSummary>
> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.payments);

  return await serverApiFetch("/api/v1/dashboard/summary");
}
