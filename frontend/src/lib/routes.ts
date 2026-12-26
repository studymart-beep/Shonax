/**
 * Route map for the SHONAX customer-facing frontend.
 *
 * This app contains only public and user-facing routes.
 */
export const ROUTES = {
  home: "/",
  download: "/download",
  terms: "/terms",
  privacy: "/privacy",
  signup: "/signup",
  login: "/login",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  verifyEmail: "/verify-email",
  dashboard: "/dashboard",
  dashboardPaymentLinksNew: "/dashboard/payment-links/new",
  dashboardPaymentLinks: "/dashboard/payment-links",
  payResult: "/pay/result",
  dashboardTransactions: "/dashboard/transactions",
  dashboardPayments: "/dashboard/payments",
  dashboardMore: "/dashboard/more",
  dashboardCustomers: "/dashboard/customers",
  dashboardPayouts: "/dashboard/payouts",
  dashboardReports: "/dashboard/reports",
  dashboardSettings: "/dashboard/settings",
  dashboardNotifications: "/dashboard/notifications",
  dashboardHelp: "/dashboard/help",
  authCallback: "/auth/callback",
} as const;

export function paymentLinkDetailRoute(id: string): string {
  return `${ROUTES.dashboardPaymentLinks}/${encodeURIComponent(id)}`;
}

export function paymentLinkEditRoute(id: string): string {
  return `${ROUTES.dashboardPaymentLinks}/${encodeURIComponent(id)}/edit`;
}

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES];

const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/;
const INTERNAL_ORIGIN = "https://shonax.invalid";

function containsUnsafeDecodedForm(value: string): boolean {
  if (!value.includes("%")) return false;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return true;
  }
  return (
    CONTROL_CHARACTERS.test(decoded) ||
    decoded.includes("\\") ||
    decoded.startsWith("//") ||
    !decoded.startsWith("/")
  );
}

/**
 * Only allow same-site relative paths for post-auth redirects.
 *
 * Rejects absolute URLs, protocol-relative paths, backslashes, control
 * characters and percent-encoded variants that browsers or routers would
 * normalise into an off-site destination (for example `/%09/evil.com`).
 */
export function safeRedirectPath(
  value: string | null | undefined,
  fallback: string = ROUTES.dashboard,
): string {
  if (typeof value !== "string" || !value) return fallback;
  if (value.length > 2048) return fallback;
  if (CONTROL_CHARACTERS.test(value) || value.includes("\\")) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (containsUnsafeDecodedForm(value)) return fallback;

  try {
    const resolved = new URL(value, INTERNAL_ORIGIN);
    if (resolved.origin !== INTERNAL_ORIGIN) return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Restrict a form-supplied return path to one dashboard section so a crafted
 * `returnTo` field cannot bounce the merchant to an unrelated route.
 */
export function safeReturnToPath(
  value: string | null | undefined,
  allowedPrefix: string,
  fallback: string,
): string {
  const path = safeRedirectPath(value, fallback);
  if (path === fallback) return fallback;
  if (
    path === allowedPrefix ||
    path.startsWith(`${allowedPrefix}/`) ||
    path.startsWith(`${allowedPrefix}?`) ||
    path.startsWith(`${allowedPrefix}#`)
  ) {
    return path;
  }
  return fallback;
}
