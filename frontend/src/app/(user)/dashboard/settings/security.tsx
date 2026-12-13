"use client";

import { useState } from "react";
import { logoutEverywhereAction } from "@/app/actions/auth";
import { PasswordResetCard } from "@/components/dashboard/password-reset-card";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { KeyRoundIcon, LockIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";

export function SecurityPage({ email }: { email: string }) {
  const [revoking, setRevoking] = useState(false);
  const [result, setResult] = useState<{
    tone: "info" | "warning";
    title: string;
    message: string;
  } | null>(null);

  async function revokeOtherSessions() {
    setResult(null);
    setRevoking(true);

    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.signOut({ scope: "others" });

      if (error) {
        setResult({
          tone: "warning",
          title: "Could not revoke other sessions",
          message: getAuthErrorMessage(error),
        });
        return;
      }

      setResult({
        tone: "info",
        title: "Other sessions revoked",
        message:
          "Every other active session for this account has been signed out. This session remains active.",
      });
    } catch {
      setResult({
        tone: "warning",
        title: "Could not revoke other sessions",
        message:
          "The authentication service is unavailable. No other session was changed.",
      });
    } finally {
      setRevoking(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-ink">Security</h2>
        <p className="mt-1 text-xs leading-5 text-ink/60">
          Password recovery and session controls for your SHONAX account.
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <KeyRoundIcon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">Change password</h3>
            <p className="mt-0.5 text-xs text-ink/55">
              Uses a single-use recovery link sent to your account email.
            </p>
          </div>
        </div>
        <div className="mt-4">
          <PasswordResetCard email={email} />
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <LockIcon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">Active sessions</h3>
            <p className="mt-0.5 text-xs text-ink/55">
              Revoke sessions on other devices without signing out here.
            </p>
          </div>
        </div>

        {result ? (
          <div className="mt-4" aria-live="polite">
            <Notice tone={result.tone} title={result.title}>
              <p>{result.message}</p>
            </Notice>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={revokeOtherSessions}
            disabled={revoking}
            className={buttonClasses("secondary", "md")}
          >
            {revoking ? "Revoking…" : "Sign out other devices"}
          </button>
          <p className="text-[11px] leading-5 text-ink/55">
            Your current session stays signed in.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <ShieldCheckIcon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Sign out everywhere
            </h3>
            <p className="mt-0.5 text-xs text-ink/55">
              Revoke every session for this account, including this device.
            </p>
          </div>
        </div>

        <form action={logoutEverywhereAction} className="mt-4">
          <button
            type="submit"
            className={buttonClasses("secondary", "md")}
          >
            Sign out of all devices
          </button>
        </form>
      </div>

      <Notice tone="info" title="Advanced protections not available">
        <p>
          Two-factor authentication and detailed login-activity history are not
          implemented in this deployment. No controls for them are shown because
          they would not protect your account.
        </p>
      </Notice>
    </div>
  );
}
