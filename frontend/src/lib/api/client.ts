import { cache } from "react";
import type {
  ApiErrorBody,
  ApiSuccess,
  Pagination,
} from "@shonax/backend/contracts";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  API_CONFIG_MESSAGES,
  resolveApiBaseUrl,
  type ApiBaseUrlConfig,
} from "./config";

export type ApiFailureReason =
  | "not_configured"
  | "unauthenticated"
  | "unavailable"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "validation"
  | "error";

export type ApiResult<T> =
  | {
      ok: true;
      data: T;
      pagination?: Pagination;
      requestId?: string;
    }
  | {
      ok: false;
      reason: ApiFailureReason;
      status: number | null;
      code: string | null;
      message: string;
    };

/**
 * Server-side API configuration.
 *
 * SHONAX_API_URL is preferred and never exposed to the browser. The public URL
 * is accepted as a fallback for simple deployments where the same base is safe
 * to publish. The production backend URL is not hardcoded.
 */
export function getApiConfig(): ApiBaseUrlConfig {
  return resolveApiBaseUrl({
    SHONAX_API_URL: process.env.SHONAX_API_URL,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  });
}

export function getApiBaseUrl(): string | null {
  return getApiConfig().baseUrl;
}

export function isBackendConfigured(): boolean {
  return Boolean(getApiBaseUrl());
}

function configFailure(config: ApiBaseUrlConfig): ApiResult<never> {
  return failure(
    "not_configured",
    null,
    config.status === "invalid"
      ? "backend_invalid_url"
      : "backend_not_configured",
    config.status === "invalid"
      ? API_CONFIG_MESSAGES.invalid
      : API_CONFIG_MESSAGES.missing,
  );
}

/**
 * Resolve the signed-in access token once per request.
 *
 * Every dashboard navigation makes several API calls, and React `cache`
 * makes them share a single Supabase session read instead of decoding the
 * cookie (and potentially refreshing it) once per call.
 */
const getAccessToken = cache(async (): Promise<string | null> => {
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
});

function failure(
  reason: ApiFailureReason,
  status: number | null,
  code: string | null,
  message: string,
): ApiResult<never> {
  return { ok: false, reason, status, code, message };
}

function mapStatus(status: number): ApiFailureReason {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 400 || status === 422) return "validation";
  if (status === 503) return "unavailable";
  return "error";
}

/**
 * Authenticated server-side API request.
 *
 * The Supabase access token is attached server-side only. The backend treats
 * that token as proof of identity and independently resolves the role.
 */
export async function serverApiFetch<T>(
  path: string,
  init: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {},
): Promise<ApiResult<T>> {
  const apiConfig = getApiConfig();
  const baseUrl = apiConfig.baseUrl;
  if (!baseUrl) {
    return configFailure(apiConfig);
  }

  const token = await getAccessToken();
  if (!token) {
    return failure(
      "unauthenticated",
      401,
      "no_session",
      "Your session is unavailable. Please sign in again.",
    );
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(init.timeoutMs ?? 15_000),
    });
  } catch {
    return failure(
      "unavailable",
      null,
      "network_error",
      "We couldn't connect right now. Please try again.",
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const body = payload as ApiErrorBody | null;
    return failure(
      mapStatus(response.status),
      response.status,
      body?.error?.code ?? null,
      body?.error?.message ?? "We couldn't complete that request. Please try again.",
    );
  }

  const body = payload as ApiSuccess<T> | null;
  if (!body || !("data" in body)) {
    return failure(
      "error",
      response.status,
      "invalid_response",
      "We received an unexpected response. Please try again.",
    );
  }

  return {
    ok: true,
    data: body.data,
    pagination: body.meta?.pagination,
    requestId: body.meta?.requestId,
  };
}

/**
 * Authenticated server-side request for file downloads (PDF/XLSX reports).
 * Errors are still decoded from the JSON error envelope.
 */
export async function serverApiFetchBinary(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<
  ApiResult<{
    body: ArrayBuffer;
    contentType: string;
    contentDisposition: string | null;
  }>
> {
  const apiConfig = getApiConfig();
  const baseUrl = apiConfig.baseUrl;
  if (!baseUrl) return configFailure(apiConfig);

  const token = await getAccessToken();
  if (!token) {
    return failure(
      "unauthenticated",
      401,
      "no_session",
      "Your session is unavailable. Please sign in again.",
    );
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/pdf, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    return failure(
      "unavailable",
      null,
      "network_error",
      "We couldn't connect right now. Please try again.",
    );
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | ApiErrorBody
      | null;
    return failure(
      mapStatus(response.status),
      response.status,
      payload?.error?.code ?? null,
      payload?.error?.message ??
        "We couldn't generate that report. Please try again.",
    );
  }

  return {
    ok: true,
    data: {
      body: await response.arrayBuffer(),
      contentType: response.headers.get("content-type") ?? "application/octet-stream",
      contentDisposition: response.headers.get("content-disposition"),
    },
  };
}

/** Public server-side request (payment-link lookup before guest checkout). */
export async function serverPublicApiFetch<T>(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<ApiResult<T>> {
  const apiConfig = getApiConfig();
  const baseUrl = apiConfig.baseUrl;
  if (!baseUrl) {
    return configFailure(apiConfig);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return failure(
      "unavailable",
      null,
      "network_error",
      "We couldn't connect right now. Please try again.",
    );
  }

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccess<T>
    | ApiErrorBody
    | null;

  if (!response.ok) {
    return failure(
      mapStatus(response.status),
      response.status,
      (payload as ApiErrorBody | null)?.error?.code ?? null,
      (payload as ApiErrorBody | null)?.error?.message ??
        "We couldn't complete that request. Please try again.",
    );
  }

  if (!payload || !("data" in payload)) {
    return failure(
      "error",
      response.status,
      "invalid_response",
      "We received an unexpected response. Please try again.",
    );
  }

  return { ok: true, data: payload.data, requestId: payload.meta?.requestId };
}

/** Download a protected text response (currently the CSV report export). */

export async function serverApiDownload(
  path: string,
): Promise<ApiResult<{ body: string; contentType: string }>> {
  const apiConfig = getApiConfig();
  const baseUrl = apiConfig.baseUrl;
  if (!baseUrl) {
    return configFailure(apiConfig);
  }

  const token = await getAccessToken();
  if (!token) {
    return failure("unauthenticated", 401, "no_session", "Please sign in again.");
  }

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      return failure(
        mapStatus(response.status),
        response.status,
        null,
        "The report export could not be generated.",
      );
    }

    return {
      ok: true,
      data: {
        body: await response.text(),
        contentType: response.headers.get("content-type") ?? "text/csv; charset=utf-8",
      },
    };
  } catch {
    return failure(
      "unavailable",
      null,
      "network_error",
      "The report export could not be generated.",
    );
  }
}
