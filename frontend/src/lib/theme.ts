/** Cookie mirroring the persisted theme so the server can paint without a flash. */
export const THEME_COOKIE = "shonax-theme";

export type ResolvedTheme = "light" | "dark";

/**
 * Resolve a stored theme preference to the actually painted theme.
 *
 * Light Mode is the SHONAX default. "system" is deliberately resolved to
 * light: the device's appearance never decides how SHONAX opens. Only an
 * explicit Dark choice produces the dark theme.
 */
export function resolveThemePreference(
  value: string | null | undefined,
): ResolvedTheme {
  return value === "dark" ? "dark" : "light";
}
