/**
 * Route map for the SHONAX admin application.
 *
 * This app contains only administrator-facing routes.
 */
export const ROUTES = {
  admin: "/admin",
  adminLogin: "/admin/login",
} as const;

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES];
