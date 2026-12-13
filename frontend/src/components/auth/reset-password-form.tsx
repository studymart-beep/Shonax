"use client";

import Link from "next/link";
import { useState } from "react";
import { ROUTES } from "@/lib/routes";
import { buttonClasses } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";

export function ResetPasswordForm({ hasSession }: { hasSession: boolean }) {
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!hasSession) {
      setError("This reset link is invalid or has expired. Request a new password reset link.");
      return;
    }
    if (!password || password.length < 8) {
      setError("Choose a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setPending(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });

      if (updateError) {
        setError(getAuthErrorMessage(updateError));
        return;
      }

      setSuccess(true);
    } catch {
      setError(
        "Password reset is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to this deployment.",
      );
    } finally {
      setPending(false);
    }
  }

  if (success) {
    return (
      <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-8">
        <h2 className="text-xl font-semibold tracking-[-0.02em] text-brand-text">
          Password updated
        </h2>
        <p className="mt-3 text-sm leading-7 text-ink/70">
          Your password has been changed. You can continue to your workspace.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <Link href={ROUTES.dashboard} className={buttonClasses("primary", "md", "w-full")}>
            Continue to dashboard
          </Link>
          <Link href={ROUTES.login} className="text-center text-sm font-semibold text-brand-text hover:text-brand-text-strong">
            Sign in instead
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-8">
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-brand-text">
        Choose a new password
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink/65">
        Enter and confirm your new password below.
      </p>

      {!hasSession ? (
        <div role="alert" className="mt-5 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-ink/80">
          This reset link is invalid or has expired. Request a new link from the
          forgot password page.
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="mt-5 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-ink/80">
          {error}
        </div>
      ) : null}

      <form className="mt-6 space-y-5" onSubmit={onSubmit} noValidate>
        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="reset-password" className="text-sm font-medium text-ink/70">
              New password
            </label>
            <button type="button" onClick={() => setShowPassword((v) => !v)} className="text-xs font-medium text-brand-text hover:text-brand-text-strong" aria-pressed={showPassword}>
              {showPassword ? "Hide passwords" : "Show passwords"}
            </button>
          </div>
          <input
            id="reset-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            disabled={pending || !hasSession}
            className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink shadow-sm outline-none transition-colors placeholder:text-ink/45 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70"
          />
        </div>
        <div>
          <label htmlFor="reset-confirm" className="text-sm font-medium text-ink/70">
            Confirm new password
          </label>
          <input
            id="reset-confirm"
            name="confirmPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm your new password"
            disabled={pending || !hasSession}
            className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink shadow-sm outline-none transition-colors placeholder:text-ink/45 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70"
          />
        </div>
        <button type="submit" disabled={pending || !hasSession} className={buttonClasses("primary", "md", "w-full")}>
          {pending ? "Updating password…" : "Update password"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink/65">
        Need a new link?{" "}
        <Link href={ROUTES.forgotPassword} className="font-semibold text-brand-text hover:text-brand-text-strong">
          Request password reset
        </Link>
      </p>
    </div>
  );
}
