/**
 * Route map for the SHONAX admin application.
 *
 * This app contains only administrator-facing routes.
 */
export const ROUTES = {
  admin: "/admin",
  adminLogin: "/admin/login",
  merchants: "/admin/merchants",
  paymentLinks: "/admin/payment-links",
  transactions: "/admin/transactions",
  revenue: "/admin/revenue",
  payouts: "/admin/payouts",
  notifications: "/admin/notifications",
  activity: "/admin/activity",
  settings: "/admin/settings",
} as const;

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES];

/** Detail route for one merchant. */
export function merchantDetailRoute(id: string): string {
  return `${ROUTES.merchants}/${encodeURIComponent(id)}`;
}
