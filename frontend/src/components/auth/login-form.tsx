"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ROUTES, safeRedirectPath } from "@/lib/routes";
import { buttonClasses } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";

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

  const inputClass =
    "mt-2 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink shadow-sm outline-none transition-colors placeholder:text-ink/45 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70";

  return (
    <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-8">
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-brand">
        Welcome back
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink/65">
        Sign in to manage your SHONAX workspace.
      </p>

      {error ? (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-ink/80"
        >
          {error}
        </div>
      ) : null}

      <form className="mt-6 space-y-5" onSubmit={onSubmit} noValidate>
        <div>
          <label htmlFor="login-email" className="text-sm font-medium text-ink/70">
            Email address
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
            disabled={pending}
            className={inputClass}
          />
          {fieldErrors.email ? (
            <p id="login-email-error" className="mt-1.5 text-xs text-accent-strong">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="login-password" className="text-sm font-medium text-ink/70">
              Password
            </label>
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="text-xs font-medium text-brand hover:text-brand-strong"
              aria-pressed={showPassword}
              aria-controls="login-password"
            >
              {showPassword ? "Hide password" : "Show password"}
            </button>
          </div>
          <input
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
            disabled={pending}
            className={inputClass}
          />
          {fieldErrors.password ? (
            <p id="login-password-error" className="mt-1.5 text-xs text-accent-strong">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-end">
          <Link
            href={ROUTES.forgotPassword}
            className="text-sm font-medium text-brand hover:text-brand-strong"
          >
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={pending}
          className={buttonClasses("primary", "md", "w-full")}
        >
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-line bg-ivory/60 px-3.5 py-3 text-xs leading-5 text-ink/65">
        <span aria-hidden="true" className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-brand" />
        <p>Sessions are stored with Supabase SSR cookies and validated by the server before protected pages render.</p>
      </div>

      <p className="mt-6 text-center text-sm text-ink/65">
        Don&apos;t have an account?{" "}
        <Link href={ROUTES.signup} className="font-semibold text-brand hover:text-brand-strong">
          Create an account
        </Link>
      </p>
    </div>
  );
}
