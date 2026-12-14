import type {
  AccountProfile,
  CheckoutSubmission,
  AccountSettings,
  CurrencyCatalog,
  Customer,
  DashboardOverview,
  LinkPayment,
  MfaRecoveryCodesResponse,
  MfaRecoveryResponse,
  MfaStatus,
  NotificationList,
  PaymentLink,
  PaymentLinkAuditEntry,
  PaymentLinkField,
  PaymentLinkStats,
  PaymentLinkSummary,
  PaymentLinkWithStats,
  Payout,
  PayoutAccountResponse,
  PublicPaymentLink,
  PublicPaymentStatus,
  ReportSummary,
  Transaction,
} from "@shonax/backend/contracts";
import {
  serverApiFetch,
  serverPublicApiFetch,
  type ApiResult,
} from "./client";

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

export function listPaymentLinks(
  options: {
    limit?: number;
    offset?: number;
    status?: string;
    search?: string;
    from?: string;
    to?: string;
  } = {},
): Promise<ApiResult<PaymentLinkWithStats[]>> {
  return serverApiFetch(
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

export function getPaymentLinksSummary(): Promise<ApiResult<PaymentLinkSummary>> {
  return serverApiFetch("/api/v1/payment-links/summary");
}

export function getPaymentLink(id: string): Promise<ApiResult<PaymentLink>> {
  return serverApiFetch(`/api/v1/payment-links/${encodeURIComponent(id)}`);
}

export function getPaymentLinkStats(
  id: string,
): Promise<ApiResult<PaymentLinkStats & { status: string; expiresAt: string | null }>> {
  return serverApiFetch(
    `/api/v1/payment-links/${encodeURIComponent(id)}/stats`,
  );
}

export function listPaymentLinkPayments(
  id: string,
  options: { limit?: number; offset?: number; status?: string } = {},
): Promise<ApiResult<LinkPayment[]>> {
  return serverApiFetch(
    `/api/v1/payment-links/${encodeURIComponent(id)}/payments${query({
      limit: options.limit ?? 25,
      offset: options.offset ?? 0,
      status: options.status,
    })}`,
  );
}

export function getPaymentLinkAudit(
  id: string,
): Promise<ApiResult<PaymentLinkAuditEntry[]>> {
  return serverApiFetch(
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

export function listPaymentLinkSubmissions(
  id: string,
): Promise<ApiResult<CheckoutSubmission[]>> {
  return serverApiFetch(`/api/v1/payment-links/${encodeURIComponent(id)}/submissions`);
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

export function getPublicCurrencyCatalog(): Promise<ApiResult<CurrencyCatalog>> {
  return serverPublicApiFetch("/api/v1/public/currencies");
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

export function listTransactions(
  options: { limit?: number; offset?: number; status?: string } = {},
): Promise<ApiResult<Transaction[]>> {
  return serverApiFetch(
    `/api/v1/transactions${query({
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
      status: options.status,
    })}`,
  );
}

export function listCustomers(
  options: { limit?: number; offset?: number; search?: string } = {},
): Promise<ApiResult<Customer[]>> {
  return serverApiFetch(
    `/api/v1/customers${query({
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
      search: options.search,
    })}`,
  );
}

export function listPayouts(
  options: { limit?: number; offset?: number; status?: string } = {},
): Promise<ApiResult<Payout[]>> {
  return serverApiFetch(
    `/api/v1/payouts${query({
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
      status: options.status,
    })}`,
  );
}

export function getReportSummary(input: {
  from: string;
  to: string;
  currency?: string;
}): Promise<ApiResult<ReportSummary>> {
  return serverApiFetch(
    `/api/v1/reports/summary${query({
      from: input.from,
      to: input.to,
      currency: input.currency,
    })}`,
  );
}

export function getAccountProfile(): Promise<ApiResult<AccountProfile>> {
  return serverApiFetch("/api/v1/account/profile");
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

export function listNotifications(
  options: { limit?: number; offset?: number } = {},
): Promise<ApiResult<NotificationList>> {
  const params = new URLSearchParams();
  if (options.limit !== undefined) params.set("limit", String(options.limit));
  if (options.offset !== undefined) params.set("offset", String(options.offset));
  const query = params.toString();
  return serverApiFetch(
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

export function getMfaStatus(): Promise<ApiResult<MfaStatus>> {
  return serverApiFetch("/api/v1/account/mfa/status");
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

export function getPayoutAccount(): Promise<ApiResult<PayoutAccountResponse>> {
  return serverApiFetch("/api/v1/account/payout-account");
}

export function savePayoutAccount(body: {
  bankName: string;
  accountNumber: string;
}): Promise<ApiResult<PayoutAccountResponse>> {
  return serverApiFetch("/api/v1/account/payout-account", {
    method: "POST",
    body,
  });
}

export function getDashboardOverview(): Promise<ApiResult<DashboardOverview>> {
  return serverApiFetch("/api/v1/dashboard");
}
