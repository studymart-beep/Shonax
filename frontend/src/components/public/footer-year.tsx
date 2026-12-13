"use client";

import { useSyncExternalStore } from "react";

/**
 * Current year, read only after hydration. Reading `new Date()` during
 * render is unstable for statically prerendered pages in this Next
 * version, so the server snapshot intentionally renders nothing.
 */
export function FooterYear() {
  const year = useSyncExternalStore(
    () => () => undefined,
    () => new Date().getFullYear(),
    () => null,
  );

  return <>{year ?? ""}</>;
}
