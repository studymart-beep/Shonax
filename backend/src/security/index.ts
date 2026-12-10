/**
 * Shared security utilities.
 *
 * TODO: add CSRF/origin checks, rate limiting, audit logging helpers,
 * and secret management integration as real backends are connected.
 */
export const SECURITY_HEADERS = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
} as const;
