/**
 * Shared validation utilities.
 *
 * Keep request/input validation here so both frontend and admin server
 * actions/routes use the same rules.
 */

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}
