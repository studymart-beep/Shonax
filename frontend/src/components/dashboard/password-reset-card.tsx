"use client";

import { useState } from "react";
import { buttonClasses } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";
import { ROUTES } from "@/lib/routes";

export function PasswordResetCard({ email }: { email: string }) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendResetLink() {
    setError(null);

    if (!email) {
      setError(
        "No account email is available. Refresh the page and try again.",
      );
      return;
    }

    setPending(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email,
        {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
            ROUTES.resetPassword,
          )}`,
        },
      );

      if (resetError) {
        setError(getAuthErrorMessage(resetError));
        return;
      }

      setSent(true);
    } catch {
      setError(
        "Password recovery is not configured yet. Add the public Supabase environment variables to this deployment.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div aria-live="polite">
      {sent ? (
        <div className="rounded-2xl border border-brand/15 bg-brand/[0.04] p-4">
          <p className="text-sm font-semibold text-brand-text">Reset link sent</p>
          <p className="mt-1 text-sm leading-6 text-ink/65">
            If the account email is available, a secure single-use link was sent
            to <span className="font-medium text-ink">{email}</span>. Open it to
            choose a new password.
          </p>
          <button
            type="button"
            onClick={() => setSent(false)}
            className={buttonClasses("secondary", "sm", "mt-4")}
          >
            Send another link
          </button>
        </div>
      ) : (
        <>
          <p className="text-sm leading-6 text-ink/65">
            Password changes use a secure, single-use email link. We will send
            it to <span className="font-medium text-ink">{email || "your account email"}</span>.
          </p>

          {error ? (
            <div
              role="alert"
              className="mt-3 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-ink/80"
            >
              {error}
            </div>
          ) : null}

          <button
            type="button"
            onClick={sendResetLink}
            disabled={pending || !email}
            className={buttonClasses("secondary", "sm", "mt-4")}
          >
            {pending ? "Sending…" : "Send password reset link"}
          </button>
        </>
      )}
    </div>
  );
}
