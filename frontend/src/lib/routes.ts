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

/**
 * Only allow same-site relative paths for post-auth redirects.
 * Prevents open-redirect abuse through the `next` query parameter.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = ROUTES.dashboard) {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}
