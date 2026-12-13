"use client";

import Link from "next/link";
import { useEffect } from "react";
import { buttonClasses } from "@/components/ui/button";
import { AlertTriangleIcon, RefreshIcon } from "@/components/ui/icons";
import { ROUTES } from "@/lib/routes";

export default function DashboardError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-xl py-6 sm:py-10">
      <div className="rounded-3xl border border-line bg-white p-6 text-center shadow-[0_24px_70px_-52px_rgba(16,61,50,0.45)] sm:p-8">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-strong">
          <AlertTriangleIcon className="h-5 w-5" />
        </span>

        <h1 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-brand-text sm:text-2xl">
          We couldn&apos;t load this section
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-ink/65">
          Your session and records remain protected. No placeholder figures are
          shown while the request fails. Try loading the section again.
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => retry()}
            className={buttonClasses("primary", "md")}
          >
            <RefreshIcon className="h-4 w-4" />
            Try again
          </button>
          <Link
            href={ROUTES.dashboard}
            className={buttonClasses("secondary", "md")}
          >
            Back to overview
          </Link>
        </div>

        <p className="mt-4 text-xs leading-5 text-ink/55">
          If this keeps happening, open{" "}
          <Link
            href={ROUTES.dashboardHelp}
            className="font-medium text-brand-text hover:text-brand-text-strong"
          >
            Help &amp; Support
          </Link>{" "}
          for account guidance.
        </p>
      </div>
    </div>
  );
}
