"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ROUTES, safeRedirectPath } from "@/lib/routes";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";
import {
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";

const inputClass =
  "h-12 w-full rounded-xl border border-ink/15 bg-white pl-12 text-[15px] text-ink shadow-sm outline-none transition-colors placeholder:text-ink/40 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70";

export function LoginForm({
  nextPath,
  initialError,
}: {
  nextPath?: string;
  initialError?: string;
}) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const next: Record<string, string> = {};
    if (!email.trim()) next.email = "Email address is required.";
    if (!password) next.password = "Password is required.";
    setFieldErrors(next);
    if (Object.keys(next).length > 0) return;

    setPending(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(getAuthErrorMessage(signInError));
        return;
      }

      router.replace(safeRedirectPath(nextPath, ROUTES.dashboard));
      router.refresh();
    } catch {
      setError(
        "Authentication is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to this deployment.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="h-full rounded-[1.25rem] border border-line/70 bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-10">
      <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-brand sm:text-4xl">
        Welcome Back
      </h1>
      <p className="mt-2.5 text-base text-ink/75">
        Sign in to your SHONAX account.
      </p>
      <span aria-hidden="true" className="mt-4 block h-1 w-14 rounded-full bg-accent" />

      {error ? (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-ink/80"
        >
          {error}
        </div>
      ) : null}

      <form className="mt-7 space-y-4" onSubmit={onSubmit} noValidate>
        <div>
          <div className="relative">
            <label htmlFor="login-email" className="sr-only">
              Email Address
            </label>
            <MailIcon
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand"
            />
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
              disabled={pending}
              className={`${inputClass} pr-4`}
            />
          </div>
          {fieldErrors.email ? (
            <p id="login-email-error" className="mt-1.5 text-xs text-accent-strong">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div>
          <div className="relative">
            <label htmlFor="login-password" className="sr-only">
              Password
            </label>
            <LockIcon
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand"
            />
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
              disabled={pending}
              className={`${inputClass} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              aria-controls="login-password"
              disabled={pending}
              className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink/60 transition-colors hover:text-brand disabled:opacity-50"
            >
              {showPassword ? (
                <EyeIcon className="h-5 w-5" aria-hidden="true" />
              ) : (
                <EyeOffIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password ? (
            <p id="login-password-error" className="mt-1.5 text-xs text-accent-strong">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <div className="flex justify-end pt-1">
          <Link
            href={ROUTES.forgotPassword}
            className="text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-strong"
          >
            Forgot your password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 text-base font-semibold text-white shadow-sm transition-colors hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 sm:h-[3.25rem]"
        >
          {pending ? (
            "Signing in…"
          ) : (
            <>
              Sign In
              <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <div className="mt-7 flex items-center gap-4">
        <span aria-hidden="true" className="h-px flex-1 bg-ink/10" />
        <p className="text-sm text-ink/60">Don&apos;t have an account?</p>
        <span aria-hidden="true" className="h-px flex-1 bg-ink/10" />
      </div>
      <p className="mt-3 text-center">
        <Link
          href={ROUTES.signup}
          className="text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-strong"
        >
          Create an Account
        </Link>
      </p>

      <div className="mt-7 flex items-center gap-3 rounded-xl bg-[#e7f4ec] px-4 py-3.5">
        <ShieldCheckIcon className="h-6 w-6 shrink-0 text-brand" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-ink">
            Your information is safe with us.
          </p>
          <p className="mt-0.5 text-xs text-ink/65">
            We use advanced security to protect your data.
          </p>
        </div>
      </div>
    </div>
  );
}
