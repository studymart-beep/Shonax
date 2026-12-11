"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { buttonClasses } from "@/components/ui/button";
import { RefreshIcon } from "@/components/ui/icons";

/**
 * Re-run the current server render without inventing fallback data.
 * Used when a record could not be loaded (for example a transient profile
 * query failure) so the user has an explicit retry action.
 */
export function RetryButton({
  label = "Try again",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      aria-live="polite"
      onClick={() => startTransition(() => router.refresh())}
      className={buttonClasses("secondary", "sm", className)}
    >
      <RefreshIcon className="h-4 w-4" />
      {pending ? "Retrying…" : label}
    </button>
  );
}
