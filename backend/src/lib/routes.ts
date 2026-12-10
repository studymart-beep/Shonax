/**
 * Central route map for SHONAX.
 *
 * Public, user and admin areas live in separate route groups so that their
 * layouts, navigation and access rules cannot leak into one another.
 */
export const ROUTES = {
  home: "/",
  signup: "/signup",
  login: "/login",
  dashboard: "/dashboard",
  adminLogin: "/admin/login",
  admin: "/admin",
} as const;

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES];
