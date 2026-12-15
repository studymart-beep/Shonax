"use client";

import { useEffect } from "react";
import type { ThemePreference } from "@shonax/backend/contracts";
import { THEME_COOKIE, resolveThemePreference } from "@/lib/theme";

/**
 * Applies a theme to the document and mirrors it into the cookie the server
 * reads on the next request, so the correct theme is painted without a flash.
 */
export function applyTheme(theme: ThemePreference): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  // The platform default is Light Mode. "system" is never allowed to hand
  // appearance control to the device, so it resolves to Light.
  const resolved = resolveThemePreference(theme);
  root.dataset.theme = resolved;
  document.cookie = `${THEME_COOKIE}=${resolved}; path=/; max-age=31536000; samesite=lax`;
  try {
    window.localStorage.setItem(THEME_COOKIE, resolved);
  } catch {
    // Storage can be unavailable (private mode); the cookie still persists.
  }
}

/**
 * Restores the persisted account theme on the current device. Rendered from the
 * dashboard layout after the account settings have loaded, so switching
 * devices or clearing cookies still ends up with the saved appearance.
 */
export function ThemeSync({ theme }: { theme: ThemePreference }) {
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  return null;
}
