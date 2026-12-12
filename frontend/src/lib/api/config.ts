/**
 * Shared API base URL resolution.
 *
 * This module intentionally does not read `process.env` itself so it can be
 * imported by server code, browser code and tests without leaking a server-only
 * variable into a client bundle. Callers pass the environment keys they are
 * allowed to read.
 *
 * Supported variables:
 * - `SHONAX_API_URL`      Server-side base URL (preferred, never shipped).
 * - `NEXT_PUBLIC_API_URL` Browser-safe base URL, inlined at build time.
 */

export const API_BASE_ENV_KEYS = [
  "SHONAX_API_URL",
  "NEXT_PUBLIC_API_URL",
] as const;

export type ApiBaseEnvKey = (typeof API_BASE_ENV_KEYS)[number];

export type ApiBaseEnv = Partial<Record<ApiBaseEnvKey, string | undefined>>;

export type ApiBaseUrlStatus = "configured" | "missing" | "invalid";

export type ApiBaseUrlConfig = {
  /** Normalized origin/base without a trailing slash or duplicated `/api/v1`. */
  baseUrl: string | null;
  status: ApiBaseUrlStatus;
  /** Which environment variable supplied the value, when one was present. */
  source: ApiBaseEnvKey | null;
};

/**
 * Normalize a configured backend base URL.
 *
 * Accepts absolute `http`/`https` URLs only. Strips trailing slashes and a
 * trailing `/api/v1`, because every API client in this app appends its own
 * `/api/v1/...` path and a pasted full API URL must not create `/api/v1/api/v1`.
 */
export function normalizeApiBaseUrl(
  raw: string | null | undefined,
): string | null {
  const value = raw?.trim();
  if (!value) return null;

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  // A base URL must not carry credentials, a query string or a fragment.
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    return null;
  }

  const pathname = parsed.pathname
    .replace(/\/+$/, "")
    .replace(/\/api\/v1$/i, "");

  return `${parsed.origin}${pathname}` || null;
}

/**
 * Resolve the first usable base URL from the supplied environment.
 *
 * `SHONAX_API_URL` wins over `NEXT_PUBLIC_API_URL`. An invalid explicitly set
 * value is reported as `invalid` instead of silently appearing unconfigured,
 * so production diagnostics can distinguish a missing variable from a typo.
 */
export function resolveApiBaseUrl(env: ApiBaseEnv): ApiBaseUrlConfig {
  let invalidSource: ApiBaseEnvKey | null = null;

  for (const key of API_BASE_ENV_KEYS) {
    const value = env[key]?.trim();
    if (!value) continue;

    const normalized = normalizeApiBaseUrl(value);
    if (normalized) {
      return { baseUrl: normalized, status: "configured", source: key };
    }

    invalidSource ??= key;
  }

  if (invalidSource) {
    return { baseUrl: null, status: "invalid", source: invalidSource };
  }

  return { baseUrl: null, status: "missing", source: null };
}

export const API_CONFIG_MESSAGES = {
  missing:
    "The SHONAX API is not configured for this deployment. Set SHONAX_API_URL (server) and NEXT_PUBLIC_API_URL (browser) to the shared backend URL.",
  invalid:
    "The SHONAX API URL is invalid. Set SHONAX_API_URL and NEXT_PUBLIC_API_URL to an absolute http(s) backend URL.",
} as const;
