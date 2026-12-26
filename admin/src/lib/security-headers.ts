/**
 * Security response headers for the admin console.
 *
 * The admin app is a restricted operator surface: it never loads R2 assets or
 * third-party scripts. Next.js 16 static shells require the inline bootstrap
 * exception, documented in the Stage 2 security report.
 */

export type SecurityHeaderEnv = {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  SHONAX_API_URL?: string;
  NEXT_PUBLIC_API_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
};

type Header = { key: string; value: string };

function originOf(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function buildContentSecurityPolicy(env: SecurityHeaderEnv): string {
  const isProduction =
    env.VERCEL_ENV === "production" || env.NODE_ENV === "production";

  const apiOrigins = [
    originOf(env.SHONAX_API_URL),
    originOf(env.NEXT_PUBLIC_API_URL),
  ].filter((value): value is string => Boolean(value));

  const supabaseOrigin = originOf(env.NEXT_PUBLIC_SUPABASE_URL);
  const connectSources = new Set<string>(["'self'", ...apiOrigins]);
  if (supabaseOrigin) {
    connectSources.add(supabaseOrigin);
    const parsed = new URL(supabaseOrigin);
    if (parsed.protocol === "https:") {
      connectSources.add(`wss://${parsed.host}`);
    }
  }
  if (!isProduction) {
    connectSources.add("ws://localhost:*");
    connectSources.add("http://localhost:*");
  }

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "form-action 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'none'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    `connect-src ${[...connectSources].join(" ")}`,
  ];

  if (isProduction) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

export function buildSecurityHeaders(env: SecurityHeaderEnv): Header[] {
  const isProduction =
    env.VERCEL_ENV === "production" || env.NODE_ENV === "production";

  const headers: Header[] = [
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(env),
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "no-referrer" },
    {
      key: "Permissions-Policy",
      value:
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
  ];

  if (isProduction) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains",
    });
  }

  return headers;
}
