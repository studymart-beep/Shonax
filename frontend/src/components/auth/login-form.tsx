"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { recoverMfaAction } from "@/app/actions/mfa";
import { ROUTES, safeRedirectPath } from "@/lib/routes";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";
import {
  ArrowRightIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  KeyRoundIcon,
  LockIcon,
  MailIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";

const inputClass =
  "h-12 w-full rounded-xl border border-ink/15 bg-white pl-12 text-[15px] text-ink shadow-sm outline-none transition-colors placeholder:text-ink/40 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70";

type Step = "credentials" | "mfa" | "recovery" | "recovered";

function normalizeCode(value: string) {
  return value.replace(/[^0-9]/g, "").slice(0, 6);
}

export function LoginForm({
  nextPath,
  initialError,
  initialMfa = false,
}: {
  nextPath?: string;
  initialError?: string;
  initialMfa?: boolean;
}) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(initialMfa);
  const [step, setStep] = useState<Step>("credentials");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");

  const destination = safeRedirectPath(nextPath, ROUTES.dashboard);

  function finishSignIn() {
    router.replace(destination);
    router.refresh();
  }

  async function beginChallenge(supabase: SupabaseClient): Promise<boolean> {
    const { data, error: listError } = await supabase.auth.mfa.listFactors();

    if (listError) {
      setError(getAuthErrorMessage(listError));
      return false;
    }

    const factor = data.totp.find((item) => item.status === "verified");
    if (!factor) {
      setError(
        "Two-factor authentication is enabled for this account, but no authenticator was found. Use a recovery code to sign in.",
      );
      setStep("recovery");
      return false;
    }

    setFactorId(factor.id);
    setStep("mfa");
    return true;
  }

  // Recovery-link redirects and fresh logins both land here. When the dashboard
  // guard sends an aal1 session back with ?mfa=1, resume the challenge instead of
  // asking for the password again.
  useEffect(() => {
    if (!initialMfa) return;
    let cancelled = false;

    async function resumeChallenge() {
      try {
        const supabase = getSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (cancelled) return;
        if (!session) {
          setError("Your session expired. Sign in with your password again.");
          return;
        }

        const assurance =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (cancelled) return;

        if (assurance.error || !assurance.data) {
          setError(
            assurance.error
              ? getAuthErrorMessage(assurance.error)
              : "We could not check your two-factor status. Try signing in again.",
          );
          return;
        }

        const { currentLevel, nextLevel } = assurance.data;
        if (currentLevel === "aal2" || nextLevel !== "aal2") {
          router.replace(destination);
          router.refresh();
          return;
        }

        await beginChallenge(supabase);
      } catch {
        if (!cancelled) {
          setError(
            "Authentication is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to this deployment.",
          );
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    }

    void resumeChallenge();

    return () => {
      cancelled = true;
    };
    // The effect intentionally runs once for the initial resume handshake.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMfa]);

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

      const assurance =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error || !assurance.data) {
        setError(
          assurance.error
            ? getAuthErrorMessage(assurance.error)
            : "We could not check your two-factor status. Try signing in again.",
        );
        return;
      }

      if (
        assurance.data.currentLevel === "aal1" &&
        assurance.data.nextLevel === "aal2"
      ) {
        await beginChallenge(supabase);
        return;
      }

      finishSignIn();
    } catch {
      setError(
        "Authentication is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to this deployment.",
      );
    } finally {
      setPending(false);
    }
  }

  async function onVerifyCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!factorId) {
      setError("The authenticator could not be identified. Try signing in again.");
      return;
    }

    const cleaned = normalizeCode(code);
    if (cleaned.length !== 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setPending(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error || !challenge.data) {
        setError(
          challenge.error
            ? getAuthErrorMessage(challenge.error)
            : "The verification challenge could not be created. Try again.",
        );
        return;
      }

      const verify = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: cleaned,
      });

      if (verify.error) {
        setError(getAuthErrorMessage(verify.error));
        setCode("");
        return;
      }

      finishSignIn();
    } catch {
      setError(
        "The authentication service is unavailable. Your code was not verified.",
      );
    } finally {
      setPending(false);
    }
  }

  async function onRecover(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const cleaned = recoveryCode.trim().toUpperCase();
    if (!cleaned) {
      setError("Enter one of your recovery codes.");
      return;
    }

    setPending(true);
    try {
      const result = await recoverMfaAction(cleaned);
      if (!result.ok) {
        setError(result.message);
        return;
      }

      // The factor and remaining codes were removed server-side. Refresh the
      // local session so the dashboard guard sees an account without MFA.
      try {
        const supabase = getSupabaseBrowserClient();
        await supabase.auth.refreshSession();
      } catch {
        // The access token remains valid; the guard re-reads factors server-side.
      }

      setStep("recovered");
    } finally {
      setPending(false);
    }
  }

  async function cancelMfa() {
    setError(null);
    setPending(true);
    try {
      const supabase = getSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // Clear the form regardless; the browser session is best-effort.
    } finally {
      setPending(false);
      setStep("credentials");
      setFactorId(null);
      setCode("");
      setRecoveryCode("");
      router.refresh();
    }
  }

  const inChallenge = step === "mfa" || step === "recovery";

  return (
    <div className="h-full rounded-[1.25rem] border border-line/70 bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-10">
      <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-brand-text sm:text-4xl">
        {step === "mfa"
          ? "Two-Step Verification"
          : step === "recovery"
            ? "Use a Recovery Code"
            : step === "recovered"
              ? "Recovered"
              : "Welcome Back"}
      </h1>
      <p className="mt-2.5 text-base text-ink/75">
        {step === "mfa"
          ? "Enter the 6-digit code from your authenticator app to finish signing in."
          : step === "recovery"
            ? "Enter one unused recovery code. It removes your authenticator so you can enrol again."
            : step === "recovered"
              ? "Your recovery code was accepted and two-factor authentication was removed."
              : "Sign in to your SHONAX account."}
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

      {step === "credentials" ? (
        <form className="mt-7 space-y-4" onSubmit={onSubmit} noValidate>
          <div>
            <div className="relative">
              <label htmlFor="login-email" className="sr-only">
                Email Address
              </label>
              <MailIcon
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-text"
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
                aria-describedby={
                  fieldErrors.email ? "login-email-error" : undefined
                }
                disabled={pending || checking}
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
                className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-text"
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
                aria-describedby={
                  fieldErrors.password ? "login-password-error" : undefined
                }
                disabled={pending || checking}
                className={`${inputClass} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                aria-controls="login-password"
                disabled={pending || checking}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink/60 transition-colors hover:text-brand-text disabled:opacity-50"
              >
                {showPassword ? (
                  <EyeIcon className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <EyeOffIcon className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </div>
            {fieldErrors.password ? (
              <p
                id="login-password-error"
                className="mt-1.5 text-xs text-accent-strong"
              >
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end pt-1">
            <Link
              href={ROUTES.forgotPassword}
              className="text-sm font-semibold text-brand-text underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-text-strong"
            >
              Forgot your password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={pending || checking}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 text-base font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 sm:h-[3.25rem]"
          >
            {checking ? (
              "Checking security…"
            ) : pending ? (
              "Signing in…"
            ) : (
              <>
                Sign In
                <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      ) : null}

      {step === "mfa" ? (
        <form className="mt-7 space-y-4" onSubmit={onVerifyCode} noValidate>
          <div className="flex items-center gap-3 rounded-xl bg-[#e7f4ec] fixed-light px-4 py-3.5">
            <ShieldCheckIcon
              className="h-6 w-6 shrink-0 text-brand-text"
              aria-hidden="true"
            />
            <p className="text-xs leading-5 text-ink/70">
              Open your authenticator app and enter the current code for SHONAX.
            </p>
          </div>

          <div>
            <label
              htmlFor="login-mfa-code"
              className="text-sm font-medium text-ink/75"
            >
              Authenticator code
            </label>
            <input
              id="login-mfa-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(normalizeCode(e.target.value))}
              placeholder="123456"
              disabled={pending}
              className="mt-2 h-14 w-full rounded-xl border border-ink/15 bg-white px-4 text-center font-mono text-2xl tracking-[0.5em] text-ink shadow-sm outline-none transition-colors placeholder:text-ink/30 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70"
            />
          </div>

          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 text-base font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 sm:h-[3.25rem]"
          >
            {pending ? "Verifying…" : "Verify and continue"}
          </button>

          <div className="flex flex-col gap-2 text-center">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep("recovery");
              }}
              disabled={pending}
              className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-brand-text underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-text-strong disabled:opacity-50"
            >
              <KeyRoundIcon className="h-4 w-4" /> Use a recovery code
            </button>
            <button
              type="button"
              onClick={cancelMfa}
              disabled={pending}
              className="text-xs font-medium text-ink/55 transition-colors hover:text-brand-text disabled:opacity-50"
            >
              Cancel and sign out
            </button>
          </div>
        </form>
      ) : null}

      {step === "recovery" ? (
        <form className="mt-7 space-y-4" onSubmit={onRecover} noValidate>
          <div>
            <label
              htmlFor="login-recovery-code"
              className="text-sm font-medium text-ink/75"
            >
              Recovery code
            </label>
            <input
              id="login-recovery-code"
              name="recoveryCode"
              autoComplete="off"
              spellCheck={false}
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
              placeholder="XXXXX-XXXXX"
              disabled={pending}
              className="mt-2 h-12 w-full rounded-xl border border-ink/15 bg-white px-4 font-mono text-base tracking-[0.2em] text-ink shadow-sm outline-none transition-colors placeholder:text-ink/30 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70"
            />
            <p className="mt-1.5 text-[11px] leading-5 text-ink/55">
              Each code works once. Using one removes your authenticator so you
              can set it up again from Security.
            </p>
          </div>

          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 text-base font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 sm:h-[3.25rem]"
          >
            {pending ? "Checking code…" : "Use recovery code"}
          </button>

          <div className="flex flex-col gap-2 text-center">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setRecoveryCode("");
                setStep("mfa");
              }}
              disabled={pending}
              className="text-sm font-semibold text-brand-text underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-text-strong disabled:opacity-50"
            >
              Back to authenticator code
            </button>
            <button
              type="button"
              onClick={cancelMfa}
              disabled={pending}
              className="text-xs font-medium text-ink/55 transition-colors hover:text-brand-text disabled:opacity-50"
            >
              Cancel and sign out
            </button>
          </div>
        </form>
      ) : null}

      {step === "recovered" ? (
        <div className="mt-7 space-y-4">
          <div className="flex items-center gap-3 rounded-xl bg-[#e7f4ec] fixed-light px-4 py-3.5">
            <CheckIcon
              className="h-6 w-6 shrink-0 text-brand-text"
              aria-hidden="true"
            />
            <p className="text-xs leading-5 text-ink/70">
              Two-factor authentication is now off for this account. Set up your
              authenticator again from Settings → Security as soon as you can.
            </p>
          </div>
          <button
            type="button"
            onClick={finishSignIn}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 text-base font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Continue to dashboard
            <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {!inChallenge && step === "credentials" ? (
        <>
          <div className="mt-7 flex items-center gap-4">
            <span aria-hidden="true" className="h-px flex-1 bg-ink/10" />
            <p className="text-sm text-ink/60">Don&apos;t have an account?</p>
            <span aria-hidden="true" className="h-px flex-1 bg-ink/10" />
          </div>
          <p className="mt-3 text-center">
            <Link
              href={ROUTES.signup}
              className="text-sm font-semibold text-brand-text underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-text-strong"
            >
              Create an Account
            </Link>
          </p>
        </>
      ) : null}

      <div className="mt-7 flex items-center gap-3 rounded-xl bg-[#e7f4ec] fixed-light px-4 py-3.5">
        <ShieldCheckIcon
          className="h-6 w-6 shrink-0 text-brand-text"
          aria-hidden="true"
        />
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
