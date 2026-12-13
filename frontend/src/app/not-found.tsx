import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ROUTES } from "@/lib/routes";
import { buttonClasses } from "@/components/ui/button";

/**
 * Resolve the 404 at request time so links reflect the current deployment's
 * Supabase configuration instead of a stale build-time snapshot.
 */
export const instant = false;

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-5 py-20 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-strong">
        404
      </p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-brand-text sm:text-4xl">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-3 max-w-md text-sm leading-7 text-ink/65">
        The link may be out of date, or the page may have moved. Nothing on your
        account was changed.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link href={ROUTES.home} className={buttonClasses("primary", "md")}>
          Back to the homepage
        </Link>
        {isSupabaseConfigured() ? (
          <Link
            href={ROUTES.dashboard}
            className={buttonClasses("secondary", "md")}
          >
            Open your workspace
          </Link>
        ) : null}
      </div>
    </main>
  );
}
