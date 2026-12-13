"use client";

import { useState } from "react";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { buttonClasses } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }

    setPending(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(ROUTES.resetPassword)}`,
        },
      );

      if (resetError) {
        setError(getAuthErrorMessage(resetError));
        return;
      }

      // Always show the same confirmation to avoid revealing whether an
      // account exists for this email address.
      setSent(true);
    } catch {
      setError(
        "Password recovery is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to this deployment.",
      );
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-8">
        <h2 className="text-xl font-semibold tracking-[-0.02em] text-brand-text">
          Check your email
        </h2>
        <p className="mt-3 text-sm leading-7 text-ink/70">
          If an account exists for <span className="font-medium text-ink">{email.trim()}</span>,
          we&apos;ve sent a password reset link. Open the link in that email to
          choose a new password.
        </p>
        <p className="mt-3 text-xs leading-6 text-ink/60">
          The link expires after a short time. If it doesn&apos;t arrive, check
          your spam folder or request another link.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setSent(false)}
            className={buttonClasses("secondary", "md", "w-full")}
          >
            Send another link
          </button>
          <Link href={ROUTES.login} className="text-center text-sm font-semibold text-brand-text hover:text-brand-text-strong">
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-8">
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-brand-text">
        Forgot your password?
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink/65">
        Enter the email address linked to your SHONAX account and we&apos;ll send
        you a secure reset link.
      </p>

      {error ? (
        <div role="alert" className="mt-5 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-ink/80">
          {error}
        </div>
      ) : null}

      <form className="mt-6 space-y-5" onSubmit={onSubmit} noValidate>
        <div>
          <label htmlFor="forgot-email" className="text-sm font-medium text-ink/70">
            Email address
          </label>
          <input
            id="forgot-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            disabled={pending}
            className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink shadow-sm outline-none transition-colors placeholder:text-ink/45 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70"
          />
        </div>
        <button type="submit" disabled={pending} className={buttonClasses("primary", "md", "w-full")}>
          {pending ? "Sending…" : "Send reset link"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink/65">
        Remembered it?{" "}
        <Link href={ROUTES.login} className="font-semibold text-brand-text hover:text-brand-text-strong">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
