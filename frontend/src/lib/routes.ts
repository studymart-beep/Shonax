/**
 * Route map for the SHONAX customer-facing frontend.
 *
 * This app contains only public and user-facing routes.
 */
export const ROUTES = {
  home: "/",
  signup: "/signup",
  login: "/login",
  dashboard: "/dashboard",
} as const;

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES];
