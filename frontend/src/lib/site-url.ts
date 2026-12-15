/**
 * Public site URL used to build customer-facing `/pay/...` links.
 *
 * Production is configured with NEXT_PUBLIC_SITE_URL=https://shonax.vercel.app.
 * Server-rendered dashboard pages fall back to the request origin (forwarded
 * host/proto) so a shareable URL is still produced on preview deployments,
 * instead of ever showing an environment-variable message to a merchant.
 */

export type SiteUrlStatus = "configured" | "missing" | "invalid";

export function normalizeSiteUrl(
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

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    return null;
  }

  const pathname = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.origin}${pathname}` || null;
}

export function resolveSiteUrl(env: {
  NEXT_PUBLIC_SITE_URL?: string | null;
}): { siteUrl: string | null; status: SiteUrlStatus } {
  const raw = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return { siteUrl: null, status: "missing" };

  const normalized = normalizeSiteUrl(raw);
  if (!normalized) return { siteUrl: null, status: "invalid" };

  return { siteUrl: normalized, status: "configured" };
}

/** Configured public site URL from environment variables (server or build). */
export function getConfiguredSiteUrl(
  env: { NEXT_PUBLIC_SITE_URL?: string | null } = {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  },
): string | null {
  return resolveSiteUrl(env).siteUrl;
}

export function siteUrlFromHeaders(headers: {
  get(name: string): string | null;
}): string | null {
  const forwardedHost = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!forwardedHost) return null;

  const forwardedProto = headers.get("x-forwarded-proto");
  const host = forwardedHost.trim().split(",")[0]?.trim();
  if (!host) return null;

  const protocol =
    forwardedProto?.trim().split(",")[0]?.trim() ||
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");

  return normalizeSiteUrl(`${protocol}://${host}`);
}

/** Build the legacy public checkout URL for a link code. */
export function buildPublicPayUrl(
  siteUrl: string | null | undefined,
  code: string,
): string | null {
  const base = normalizeSiteUrl(siteUrl);
  if (!base) return null;
  return `${base}/pay/${encodeURIComponent(code)}`;
}

/**
 * Build the branded `/p/<slug>` URL. Existing links without a slug keep using
 * their original `/pay/<code>` URL, so previously shared links never break.
 */
export function buildPublicSlugUrl(
  siteUrl: string | null | undefined,
  slug: string,
): string | null {
  const base = normalizeSiteUrl(siteUrl);
  if (!base) return null;
  return `${base}/p/${encodeURIComponent(slug)}`;
}
