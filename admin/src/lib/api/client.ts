import type {
  AdminOverview,
  ApiErrorBody,
  ApiSuccess,
  Pagination,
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

export function getAdminOverview(): Promise<AdminApiResult<AdminOverview>> {
  return adminApiFetch<AdminOverview>("/api/v1/admin/overview");
}
