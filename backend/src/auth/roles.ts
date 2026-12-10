import { ROUTES } from "../lib/routes";

/**
 * Roles understood by the shared SHONAX backend.
 *
 * Keep this list intentionally small. New roles must be added here so that
 * server-side guards and registration policy stay in sync.
 */
export const ROLES = ["user", "admin"] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** The landing page for an authenticated role. */
export function getRoleHome(role: Role): string {
  return role === "admin" ? ROUTES.admin : ROUTES.dashboard;
}

/** The sign-in screen that belongs to a protected area. */
export function getLoginRoute(role: Role): string {
  return role === "admin" ? ROUTES.adminLogin : ROUTES.login;
}
