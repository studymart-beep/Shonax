"use client";

import { useEffect, useState } from "react";

/**
 * Current year computed after mount. Reading `new Date()` during render
 * is unstable for statically prerendered pages in this Next version.
 */
export function FooterYear() {
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return <>{year ?? ""}</>;
}
