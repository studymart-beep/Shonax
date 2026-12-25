import type {
  AdminAuditLog,
  AdminCommission,
  AdminDispute,
  AdminFinancialSummary,
  AdminMerchant,
  AdminMerchantDetail,
  AdminNotificationList,
  AdminOverview,
  AdminPaymentLink,
  AdminPayout,
  AdminPayoutStatusSummary,
  AdminRefund,
  AdminSession,
  AdminTransaction,
  ApiErrorBody,
  ApiSuccess,
  Pagination,
  PlatformSettings,
} from "@shonax/backend/contracts";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export type AdminApiResult<T> =
  | {
      ok: true;
      data: T;
      pagination?: Pagination;
      requestId?: string;
    }
  | {
      ok: false;
      status: number | null;
      code: string | null;
      message: string;
    };

/** Filters understood by the admin listing endpoints. */
export type AdminListQuery = {
  limit?: number;
  offset?: number;
  search?: string;
  status?: string;
  from?: string;
  to?: string;
  ownerId?: string;
  action?: string;
  actorId?: string;
  actorRole?: string;
  resourceType?: string;
};

/**
 * Admin API base URL.
 *
 * SHONAX_API_URL is server-only and preferred. The public URL is accepted for
 * deployments where the backend base is safe to publish. No production URL is
 * hardcoded here.
 */
export function getAdminApiBaseUrl(): string | null {
  const value =
    process.env.SHONAX_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    "";
  // Strip trailing slashes, then a trailing "/api/v1" suffix if present,
  // so paths like "/api/v1/admin/overview" are never double-prefixed
  // when the configured base already includes the API prefix.
  const stripped = value
    .replace(/\/+$/, "")
    .replace(/\/api\/v1$/, "")
    .replace(/\/+$/, "");
  return stripped || null;
}

export function isAdminApiConfigured(): boolean {
  return Boolean(getAdminApiBaseUrl());
}

function queryString(
  params: Record<string, string | number | undefined | null>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : "";
}

async function getAdminAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = await getSupabaseServerClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  } catch {
    return null;
  }
}

/**
 * Authenticated server-side request to the shared SHONAX API.
 *
 * The browser never receives a service-role key. The backend independently
 * resolves the caller's role from `public.user_roles`; the admin UI never sends
 * or trusts a role of its own.
 */
export async function adminApiFetch<T>(
  path: string,
  init: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
    timeoutMs?: number;
  } = {},
): Promise<AdminApiResult<T>> {
  const baseUrl = getAdminApiBaseUrl();
  if (!baseUrl) {
    return {
      ok: false,
      status: null,
      code: "backend_not_configured",
      message: "The SHONAX API is not configured for this deployment.",
    };
  }

  const token = await getAdminAccessToken();
  if (!token) {
    return {
      ok: false,
      status: 401,
      code: "no_session",
      message: "An administrator session is required.",
    };
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(init.timeoutMs ?? 15_000),
    });
  } catch {
    return {
      ok: false,
      status: null,
      code: "network_error",
      message: "The SHONAX API could not be reached.",
    };
  }

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccess<T>
    | ApiErrorBody
    | null;

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      code: (payload as ApiErrorBody | null)?.error?.code ?? null,
      message:
        (payload as ApiErrorBody | null)?.error?.message ??
        "The SHONAX API could not complete this request.",
    };
  }

  if (!payload || !("data" in payload)) {
    return {
      ok: false,
      status: response.status,
      code: "invalid_response",
      message: "The SHONAX API returned an unexpected response.",
    };
  }

  return {
    ok: true,
    data: payload.data,
    pagination: payload.meta?.pagination,
    requestId: payload.meta?.requestId,
  };
}

export function isAccessDenied(result: {
  status: number | null;
  code: string | null;
}): boolean {
  if (result.status === 401 || result.status === 403) return true;
  const code = (result.code ?? "").toLowerCase();
  return (
    code.includes("forbidden") ||
    code.includes("unauthorized") ||
    code.includes("not_admin") ||
    code.includes("admin_required")
  );
}

// ---------------------------------------------------------------------------
// Admin endpoints
// ---------------------------------------------------------------------------

export function getAdminSession(): Promise<AdminApiResult<AdminSession>> {
  return adminApiFetch<AdminSession>("/api/v1/admin/session");
}

export function getAdminOverview(): Promise<AdminApiResult<AdminOverview>> {
  return adminApiFetch<AdminOverview>("/api/v1/admin/overview");
}

export function getAdminFinanceSummary(): Promise<
  AdminApiResult<AdminFinancialSummary>
> {
  return adminApiFetch<AdminFinancialSummary>("/api/v1/admin/finance-summary");
}

export function getAdminMerchants(
  options: AdminListQuery = {},
): Promise<AdminApiResult<AdminMerchant[]>> {
  return adminApiFetch<AdminMerchant[]>(
    `/api/v1/admin/users${queryString({
      limit: options.limit,
      offset: options.offset,
      search: options.search,
    })}`,
  );
}

export function getAdminMerchant(
  id: string,
): Promise<AdminApiResult<AdminMerchantDetail>> {
  return adminApiFetch<AdminMerchantDetail>(
    `/api/v1/admin/users/${encodeURIComponent(id)}`,
  );
}

export function getAdminPaymentLinks(
  options: AdminListQuery = {},
): Promise<AdminApiResult<AdminPaymentLink[]>> {
  return adminApiFetch<AdminPaymentLink[]>(
    `/api/v1/admin/payment-links${queryString({
      limit: options.limit,
      offset: options.offset,
      search: options.search,
      status: options.status,
      ownerId: options.ownerId,
    })}`,
  );
}

export function getAdminTransactions(
  options: AdminListQuery = {},
): Promise<AdminApiResult<AdminTransaction[]>> {
  return adminApiFetch<AdminTransaction[]>(
    `/api/v1/admin/transactions${queryString({
      limit: options.limit,
      offset: options.offset,
      search: options.search,
      status: options.status,
      from: options.from,
      to: options.to,
    })}`,
  );
}

export function getAdminCommissions(
  options: AdminListQuery = {},
): Promise<AdminApiResult<AdminCommission[]>> {
  return adminApiFetch<AdminCommission[]>(
    `/api/v1/admin/commissions${queryString({
      limit: options.limit,
      offset: options.offset,
    })}`,
  );
}

export function getAdminPayouts(
  options: AdminListQuery = {},
): Promise<AdminApiResult<AdminPayout[]>> {
  return adminApiFetch<AdminPayout[]>(
    `/api/v1/admin/settlements${queryString({
      limit: options.limit,
      offset: options.offset,
      status: options.status,
      search: options.search,
    })}`,
  );
}

export function getAdminPayoutSummary(): Promise<
  AdminApiResult<{
    currency: string;
    totals: AdminPayoutStatusSummary[] | null;
  }>
> {
  return adminApiFetch("/api/v1/admin/settlements/summary");
}

export function getAdminRefunds(
  options: AdminListQuery = {},
): Promise<AdminApiResult<AdminRefund[]>> {
  return adminApiFetch<AdminRefund[]>(
    `/api/v1/admin/refunds${queryString({
      limit: options.limit,
      offset: options.offset,
    })}`,
  );
}

export function getAdminDisputes(
  options: AdminListQuery = {},
): Promise<AdminApiResult<AdminDispute[]>> {
  return adminApiFetch<AdminDispute[]>(
    `/api/v1/admin/disputes${queryString({
      limit: options.limit,
      offset: options.offset,
    })}`,
  );
}

export function getAdminAuditLogs(
  options: AdminListQuery = {},
): Promise<AdminApiResult<AdminAuditLog[]>> {
  return adminApiFetch<AdminAuditLog[]>(
    `/api/v1/admin/audit-logs${queryString({
      limit: options.limit,
      offset: options.offset,
      action: options.action,
      actorId: options.actorId,
      actorRole: options.actorRole,
      resourceType: options.resourceType,
      search: options.search,
    })}`,
  );
}

export function getAdminSettings(): Promise<AdminApiResult<PlatformSettings>> {
  return adminApiFetch<PlatformSettings>("/api/v1/admin/settings");
}

export function getAdminNotifications(
  options: AdminListQuery & { unreadOnly?: boolean } = {},
): Promise<AdminApiResult<AdminNotificationList>> {
  return adminApiFetch<AdminNotificationList>(
    `/api/v1/admin/notifications${queryString({
      limit: options.limit,
      offset: options.offset,
      status: options.unreadOnly ? "unread" : undefined,
    })}`,
  );
}

export function getAdminNotificationUnreadCount(): Promise<
  AdminApiResult<{ unreadCount: number }>
> {
  return adminApiFetch("/api/v1/admin/notifications/unread-count");
}

export function markAdminNotificationRead(
  id: string,
): Promise<AdminApiResult<{ read: boolean }>> {
  return adminApiFetch(
    `/api/v1/admin/notifications/${encodeURIComponent(id)}/read`,
    { method: "POST", body: {} },
  );
}

export function markAllAdminNotificationsRead(): Promise<
  AdminApiResult<{ updated: number }>
> {
  return adminApiFetch("/api/v1/admin/notifications/read-all", {
    method: "POST",
    body: {},
  });
}

export type AdminSettlementPreview = {
  grossMinor: number;
  commissionMinor: number;
  netMinor: number;
  currency: string;
  from: string;
  to: string;
  successfulCount: number;
};

export function getAdminSettlementBalance(
  ownerId: string,
): Promise<AdminApiResult<AdminSettlementPreview>> {
  return adminApiFetch<AdminSettlementPreview>(
    `/api/v1/admin/settlements/${encodeURIComponent(ownerId)}/balance`,
  );
}
