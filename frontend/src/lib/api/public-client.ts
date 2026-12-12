"use client";

import type { ApiErrorBody, ApiSuccess } from "@shonax/backend/contracts";
import { resolveApiBaseUrl, type ApiBaseUrlConfig } from "./config";

export type PublicApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number | null; code: string | null; message: string };

/**
 * Browser configuration may only read the public variable. It is inlined at
 * build time, so a production build must have NEXT_PUBLIC_API_URL set before
 * `next build` runs.
 */
export function getPublicApiConfig(): ApiBaseUrlConfig {
  return resolveApiBaseUrl({
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  });
}

export function getPublicApiBaseUrl(): string | null {
  return getPublicApiConfig().baseUrl;
}

/**
 * Public, unauthenticated API request used only by guest checkout.
 * It never includes credentials and never trusts a client-side success flag.
 */
export async function publicApiFetch<T>(
  path: string,
  init: {
    method?: "GET" | "POST";
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<PublicApiResult<T>> {
  const apiConfig = getPublicApiConfig();
  const baseUrl = apiConfig.baseUrl;
  if (!baseUrl) {
    return {
      ok: false,
      status: null,
      code:
        apiConfig.status === "invalid"
          ? "backend_invalid_url"
          : "backend_not_configured",
      message:
        apiConfig.status === "invalid"
          ? "The secure payment service URL is not valid on this deployment. No amount has been charged."
          : "Online payments are not configured for this deployment yet.",
    };
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? "POST",
      headers: {
        Accept: "application/json",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return {
      ok: false,
      status: null,
      code: "network_error",
      message: "We could not reach the secure payment service. Please try again.",
    };
  }

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccess<T>
    | ApiErrorBody
    | null;

  if (!response.ok) {
    const error = payload as ApiErrorBody | null;
    return {
      ok: false,
      status: response.status,
      code: error?.error?.code ?? null,
      message:
        error?.error?.message ??
        "The secure payment service could not start this checkout.",
    };
  }

  if (!payload || !("data" in payload)) {
    return {
      ok: false,
      status: response.status,
      code: "invalid_response",
      message: "The secure payment service returned an unexpected response.",
    };
  }

  return { ok: true, data: payload.data };
}
