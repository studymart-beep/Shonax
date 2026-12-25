import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/routes";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { PoweredByRoyce, ShonaxLogo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/feedback";
import { AdminLoginForm } from "@/components/auth/admin-login-form";
import { ArrowUpRightIcon, LockIcon } from "@/components/ui/icons";
import { SkipLink } from "@/components/ui/skip-link";

export const instant = false;

export const metadata: Metadata = {
  title: "Admin sign in",
  description: "Sign in to the restricted SHONAX admin console.",
  robots: {
    index: false,
    follow: false,
  },
};

type AdminLoginPageProps = {
  searchParams?: Promise<{ mfa?: string }>;
};

export default async function AdminLoginPage({
  searchParams,
}: AdminLoginPageProps = {}) {
  let signedIn = false;
  let mfaPending = false;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await getSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      signedIn = Boolean(user);
      if (signedIn) {
        const { data: assurance } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        mfaPending =
          assurance?.currentLevel !== "aal2" &&
          assurance?.nextLevel === "aal2";
      }
    } catch {
      // Rendering the form is the safe fallback; the console layout still
      // enforces the administrator role for anything it can reach.
    }
  }

  if (signedIn && !mfaPending) redirect(ROUTES.admin);

  const params = searchParams ? await searchParams : {};
  const initialMfa = mfaPending || params.mfa === "1";

  const frontendBase = (
    process.env.NEXT_PUBLIC_FRONTEND_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");

  return (
    <div
      data-surface="dark"
      className="relative flex min-h-full flex-1 flex-col overflow-hidden bg-night text-white"
    >
      <SkipLink />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(244,119,53,0.11),transparent_36%),radial-gradient(circle_at_bottom_left,rgba(16,61,50,0.55),transparent_48%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-dot-grid-dark opacity-20"
      />

      <header className="relative border-b border-white/10">
        <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2 sm:px-8">
          <div className="flex items-center gap-3">
            <Link
              href={ROUTES.adminLogin}
              className="rounded-md"
              aria-label="SHONAX admin console"
            >
              <ShonaxLogo tone="light" />
            </Link>
            <Badge tone="dark">Admin</Badge>
          </div>
          <div className="flex items-center gap-5">
            <Link
              href={frontendBase || "/"}
              className="text-sm font-medium text-white/70 transition-colors hover:text-white"
            >
              Back to SHONAX
            </Link>
          </div>
        </div>
      </header>

      <main
        id="main"
        className="relative flex flex-1 items-center justify-center px-5 py-12 sm:py-16"
      >
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-3">
            <span className="h-px w-8 bg-accent" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
              Restricted area
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-night-panel p-6 shadow-[0_40px_120px_-60px_rgba(0,0,0,0.9)] sm:p-8">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 text-accent ring-1 ring-white/10">
              <LockIcon className="h-6 w-6" />
            </span>

            <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-white">
              Admin console
            </h1>
            <p className="mt-2 text-sm leading-7 text-white/60">
              Sign in to manage platform operations. Admin accounts are
              provisioned separately and are never created through public
              sign-up.
            </p>

            <AdminLoginForm initialMfa={initialMfa} />

            <div className="mt-6 border-t border-white/10 pt-5 text-center text-xs text-white/55">
              Looking for your user workspace?{" "}
              <Link
                href={`${frontendBase}/login`}
                className="inline-flex items-center gap-1 font-medium text-white/70 hover:text-white"
              >
                User sign in
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <p className="mt-5 text-center text-xs text-white/50">
            Administrator access is provisioned by a trusted server-side
            process.
          </p>
        </div>
      </main>

      <footer className="relative border-t border-white/10">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-5 py-5 text-xs text-white/55 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>Restricted access · SHONAX administration</p>
          <PoweredByRoyce tone="light" />
        </div>
      </footer>
    </div>
  );
}
