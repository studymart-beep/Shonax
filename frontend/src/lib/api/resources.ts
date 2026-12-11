import type {
  AccountProfile,
  AccountSettings,
  Customer,
  DashboardOverview,
  PaymentLink,
  Payout,
  PublicPaymentLink,
  ReportSummary,
  Transaction,
} from "@shonax/backend/contracts";
import {
  serverApiFetch,
  serverPublicApiFetch,
  type ApiResult,
} from "./client";

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const value = search.toString();
  return value ? `?${value}` : "";
}

export function listPaymentLinks(
  options: { limit?: number; offset?: number; status?: string } = {},
): Promise<ApiResult<PaymentLink[]>> {
  return serverApiFetch(
    `/api/v1/payment-links${query({
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
      status: options.status,
    })}`,
  );
}

export function createPaymentLink(body: {
  title: string;
  description: string | null;
  amountMinor: number;
  currency: string;
}): Promise<ApiResult<PaymentLink>> {
  return serverApiFetch("/api/v1/payment-links", { method: "POST", body });
}

export async function disablePaymentLink(id: string): Promise<ApiResult<{ id: string }>> {
  return serverApiFetch(`/api/v1/payment-links/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function getPublicPaymentLink(
  code: string,
): Promise<ApiResult<PublicPaymentLink>> {
  return serverPublicApiFetch(
    `/api/v1/public/payment-links/${encodeURIComponent(code)}`,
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

export function getDashboardOverview(): Promise<ApiResult<DashboardOverview>> {
  return serverApiFetch("/api/v1/dashboard");
}
