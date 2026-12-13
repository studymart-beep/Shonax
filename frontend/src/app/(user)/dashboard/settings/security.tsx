"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MfaStatus } from "@shonax/backend/contracts";
import {
  completeMfaEnrollmentAction,
  disableMfaAction,
  generateRecoveryCodesAction,
} from "@/app/actions/mfa";
import { logoutEverywhereAction } from "@/app/actions/auth";
import { PasswordResetCard } from "@/components/dashboard/password-reset-card";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  KeyRoundIcon,
  LockIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";

type Enrollment = {
  factorId: string;
  qrCode: string;
  secret: string;
};

type Feedback = { tone: "info" | "warning"; title: string; message: string };

export function SecurityPage({
  email,
  initialStatus,
  statusError,
}: {
  email: string;
  initialStatus: MfaStatus | null;
  statusError: string | null;
}) {
  const router = useRouter();
  const [revoking, setRevoking] = useState(false);
  const [result, setResult] = useState<Feedback | null>(null);

  const [status, setStatus] = useState<MfaStatus | null>(initialStatus);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [confirmDisable, setConfirmDisable] = useState(false);

  const enabled = status?.enabled ?? false;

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

  async function startEnrollment() {
    setMfaError(null);
    setRecoveryCodes(null);
    setBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "SHONAX authenticator",
      });

      if (error || !data?.totp) {
        setMfaError(
          error
            ? getAuthErrorMessage(error)
            : "The authenticator could not be created. Try again.",
        );
        return;
      }

      setEnrollment({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setCode("");
    } catch {
      setMfaError(
        "The authentication service is unavailable. No change was made.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function cancelEnrollment() {
    const current = enrollment;
    setEnrollment(null);
    setCode("");
    setMfaError(null);
    if (!current) return;
    try {
      const supabase = getSupabaseBrowserClient();
      await supabase.auth.mfa.unenroll({ factorId: current.factorId });
    } catch {
      // The unverified factor is harmless; a retry starts a new one.
    }
    router.refresh();
  }

  async function verifyEnrollment() {
    if (!enrollment) return;
    const cleaned = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
      setMfaError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setBusy(true);
    setMfaError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const challenge = await supabase.auth.mfa.challenge({
        factorId: enrollment.factorId,
      });
      if (challenge.error || !challenge.data) {
        setMfaError(
          challenge.error
            ? getAuthErrorMessage(challenge.error)
            : "The verification challenge could not be created.",
        );
        return;
      }

      const verify = await supabase.auth.mfa.verify({
        factorId: enrollment.factorId,
        challengeId: challenge.data.id,
        code: cleaned,
      });
      if (verify.error) {
        setMfaError(getAuthErrorMessage(verify.error));
        return;
      }

      // The factor is verified at Supabase. Record it and issue recovery codes.
      const recorded = await completeMfaEnrollmentAction();
      if (!recorded.ok) {
        setMfaError(recorded.message);
        return;
      }

      const codes = await generateRecoveryCodesAction();
      setEnrollment(null);
      setCode("");
      setStatus((previous) =>
        previous
          ? {
              ...previous,
              enabled: true,
              aal: "aal2",
              factors: [
                {
                  id: enrollment.factorId,
                  type: "totp",
                  status: "verified",
                  friendlyName: "SHONAX authenticator",
                  createdAt: new Date().toISOString(),
                },
              ],
              recoveryCodesRemaining: codes.ok
                ? (codes.codes?.length ?? previous.recoveryCodesRemaining)
                : previous.recoveryCodesRemaining,
            }
          : previous,
      );
      setRecoveryCodes(codes.ok ? (codes.codes ?? []) : null);
      setResult({
        tone: "info",
        title: "Two-step verification enabled",
        message: codes.ok
          ? recorded.message
          : `${recorded.message} Recovery codes could not be generated — open Security again to create them.`,
      });
      router.refresh();
    } catch {
      setMfaError(
        "The authentication service is unavailable. Your authenticator was not enabled.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function regenerateCodes() {
    setBusy(true);
    setMfaError(null);
    try {
      const generated = await generateRecoveryCodesAction();
      if (!generated.ok) {
        setMfaError(generated.message);
        return;
      }
      setRecoveryCodes(generated.codes ?? []);
      setStatus((previous) =>
        previous
          ? {
              ...previous,
              recoveryCodesRemaining:
                generated.codes?.length ?? previous.recoveryCodesRemaining,
            }
          : previous,
      );
      setResult({
        tone: "info",
        title: "Recovery codes regenerated",
        message: generated.message,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setMfaError(null);
    try {
      const disabled = await disableMfaAction();
      if (!disabled.ok) {
        setMfaError(disabled.message);
        return;
      }
      setStatus((previous) =>
        previous
          ? {
              ...previous,
              enabled: false,
              factors: [],
              recoveryCodesRemaining: 0,
            }
          : previous,
      );
      setRecoveryCodes(null);
      setConfirmDisable(false);
      setResult({
        tone: "info",
        title: "Two-step verification turned off",
        message: disabled.message,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function copyCodes() {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setResult({
        tone: "info",
        title: "Recovery codes copied",
        message: "Keep them somewhere safe and offline.",
      });
    } catch {
      setResult({
        tone: "warning",
        title: "Could not copy automatically",
        message: "Select the codes and copy them manually.",
      });
    }
  }

  function downloadCodes() {
    if (!recoveryCodes) return;
    const blob = new Blob(
      [
        "SHONAX backup recovery codes\n",
        "Each code can be used once.\n\n",
        recoveryCodes.join("\n"),
        "\n",
      ],
      { type: "text/plain" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "shonax-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-ink">Security</h2>
        <p className="mt-1 text-xs leading-5 text-ink/60">
          Password recovery, two-step verification and session controls for
          your SHONAX account.
        </p>
      </div>

      {result ? (
        <div aria-live="polite">
          <Notice tone={result.tone} title={result.title}>
            <p>{result.message}</p>
          </Notice>
        </div>
      ) : null}

      <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
            <ShieldCheckIcon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Two-step verification
            </h3>
            <p className="mt-0.5 text-xs text-ink/55">
              {enabled
                ? "An authenticator app is required when you sign in."
                : "Add an authenticator app for an extra sign-in step."}
            </p>
          </div>
        </div>

        {statusError ? (
          <div className="mt-4">
            <Notice tone="warning" title="Two-step verification status unavailable">
              <p>{statusError}</p>
            </Notice>
          </div>
        ) : null}

        {mfaError ? (
          <div className="mt-4" aria-live="polite">
            <Notice tone="warning" title="Two-step verification change failed">
              <p>{mfaError}</p>
            </Notice>
          </div>
        ) : null}

        {!enabled && !enrollment ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={startEnrollment}
              disabled={busy || Boolean(statusError)}
              className={buttonClasses("primary", "md")}
            >
              {busy ? "Preparing…" : "Enable authenticator app"}
            </button>
            <p className="text-[11px] leading-5 text-ink/55">
              You&apos;ll scan a QR code and confirm a 6-digit code before it is
              turned on.
            </p>
          </div>
        ) : null}

        {enrollment ? (
          <div className="mt-5 space-y-4 rounded-2xl border border-line bg-ivory/40 p-4">
            <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:items-start">
              <div className="mx-auto rounded-xl border border-line bg-white p-3">
                {/* Supabase returns an SVG data URI for the TOTP QR code. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={enrollment.qrCode}
                  alt="QR code for your authenticator app"
                  width={160}
                  height={160}
                  className="h-40 w-40"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  Scan this QR code
                </p>
                <p className="mt-1 text-xs leading-5 text-ink/60">
                  Use Google Authenticator, 1Password, Authy or another authenticator app.
                  If you cannot scan, enter this setup key manually.
                </p>
                <code className="mt-3 block break-all rounded-lg border border-line bg-white px-3 py-2 font-mono text-xs text-ink">
                  {enrollment.secret}
                </code>
                <label
                  htmlFor="mfa-code"
                  className="mt-4 block text-sm font-medium text-ink/70"
                >
                  6-digit verification code
                </label>
                <input
                  id="mfa-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9 ]*"
                  maxLength={7}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  disabled={busy}
                  className="mt-2 h-11 w-full max-w-[12rem] rounded-xl border border-line bg-white px-3.5 font-mono text-base tracking-[0.35em] text-ink shadow-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-60"
                  placeholder="123456"
                />
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={verifyEnrollment}
                    disabled={busy}
                    className={buttonClasses("primary", "md")}
                  >
                    {busy ? "Verifying…" : "Verify and enable"}
                  </button>
                  <button
                    type="button"
                    onClick={cancelEnrollment}
                    disabled={busy}
                    className={buttonClasses("secondary", "md")}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {enabled && !enrollment ? (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-ivory/60 px-4 py-3 text-xs text-ink/65">
              <span className="inline-flex items-center gap-1.5 font-semibold text-brand-text">
                <CheckIcon className="h-4 w-4" /> Enabled
              </span>
              <span>
                Recovery codes remaining:{" "}
                <strong className="text-ink">
                  {status?.recoveryCodesRemaining ?? 0}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={regenerateCodes}
                disabled={busy}
                className={buttonClasses("secondary", "md")}
              >
                {busy ? "Generating…" : "Generate new recovery codes"}
              </button>
              {!confirmDisable ? (
                <button
                  type="button"
                  onClick={() => setConfirmDisable(true)}
                  disabled={busy}
                  className={buttonClasses("secondary", "md")}
                >
                  Turn off two-step verification
                </button>
              ) : null}
            </div>

            {confirmDisable ? (
              <div className="rounded-xl border border-accent/30 bg-accent/[0.08] p-4">
                <p className="text-sm font-semibold text-ink">
                  Turn off two-step verification?
                </p>
                <p className="mt-1 text-xs leading-5 text-ink/65">
                  Your authenticator and remaining recovery codes will stop
                  working immediately. You can enable it again at any time.
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={disable}
                    disabled={busy}
                    className={buttonClasses("primary", "md")}
                  >
                    {busy ? "Turning off…" : "Yes, turn it off"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDisable(false)}
                    disabled={busy}
                    className={buttonClasses("secondary", "md")}
                  >
                    Keep it enabled
                  </button>
                </div>
              </div>
            ) : null}

            <p className="text-[11px] leading-5 text-ink/55">
              Lost your authenticator? Use a recovery code on the sign-in screen.
              Using one removes the authenticator so you can enrol again.
            </p>
          </div>
        ) : null}

        {recoveryCodes ? (
          <div className="mt-5 rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-ink">
                  Save your recovery codes
                </p>
                <p className="mt-1 text-xs leading-5 text-ink/60">
                  Each code can be used once. They are shown only now and
                  cannot be viewed again. Keep them somewhere safe.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={copyCodes}
                  className={buttonClasses("secondary", "sm")}
                >
                  <CopyIcon className="h-4 w-4" /> Copy
                </button>
                <button
                  type="button"
                  onClick={downloadCodes}
                  className={buttonClasses("secondary", "sm")}
                >
                  <DownloadIcon className="h-4 w-4" /> Download
                </button>
              </div>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {recoveryCodes.map((recoveryCode) => (
                <li
                  key={recoveryCode}
                  className="rounded-lg border border-line bg-ivory/50 px-3 py-2 font-mono text-sm tracking-wider text-ink"
                >
                  {recoveryCode}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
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
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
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
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
            <LockIcon className="h-5 w-5" />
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
          <button type="submit" className={buttonClasses("secondary", "md")}>
            Sign out of all devices
          </button>
        </form>
      </div>
    </div>
  );
}
