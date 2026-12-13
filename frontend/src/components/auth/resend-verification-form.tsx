"use client";

import Link from "next/link";
import { useState } from "react";
import { ROUTES } from "@/lib/routes";
import { buttonClasses } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";

export function ResendVerificationForm({ initialEmail = "" }: { initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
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
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(ROUTES.dashboard)}`,
        },
      });

      if (resendError) {
        setError(getAuthErrorMessage(resendError));
        return;
      }

      setSent(true);
    } catch {
      setError(
        "Email verification is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to this deployment.",
      );
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-brand/15 bg-brand/[0.04] p-4">
        <p className="text-sm font-semibold text-brand-text">Verification email sent</p>
        <p className="mt-1 text-sm leading-6 text-ink/70">
          Check your inbox for a new verification link. If you don&apos;t see it,
          check your spam folder.
        </p>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit} noValidate>
      {error ? (
        <div role="alert" className="rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-ink/80">
          {error}
        </div>
      ) : null}
      <div>
        <label htmlFor="verify-email" className="text-sm font-medium text-ink/70">
          Email address
        </label>
        <input
          id="verify-email"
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
        {pending ? "Sending…" : "Resend verification email"}
      </button>
      <Link href={ROUTES.login} className="block text-center text-sm font-semibold text-brand-text hover:text-brand-text-strong">
        Back to sign in
      </Link>
    </form>
  );
}
