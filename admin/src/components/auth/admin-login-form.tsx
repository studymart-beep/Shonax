"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AuthError, SupabaseClient } from "@supabase/supabase-js";
import { ROUTES } from "@/lib/routes";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { buttonClasses } from "@/components/ui/button";
import { TextField } from "@/components/ui/form-field";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getAuthErrorMessage(error: AuthError | null): string {
  if (!error) return "Something went wrong. Please try again.";

  const message = error.message.toLowerCase();
  const code = (error.code ?? "").toLowerCase();

  if (
    code.includes("email_not_confirmed") ||
    message.includes("email not confirmed")
  ) {
    return "Your email address is not verified yet. Check your inbox for the verification link, then sign in again.";
  }

  if (
    code.includes("invalid_credentials") ||
    message.includes("invalid login credentials")
  ) {
    return "The email address or password is incorrect. Please check your details and try again.";
  }

  if (code.includes("rate_limit") || message.includes("rate limit")) {
    return "Too many attempts. Please wait a moment and try again.";
  }

  if (
    code.includes("invalid_code") ||
    message.includes("invalid totp") ||
    message.includes("invalid code")
  ) {
    return "That verification code is incorrect or has expired.";
  }

  return "We could not complete that request. Please check your details and try again.";
}

async function findVerifiedTotpFactor(
  supabase: SupabaseClient,
): Promise<string | null> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) return null;
  const factor = data.totp.find((item) => item.status === "verified");
  return factor?.id ?? null;
}

export function AdminLoginForm({ initialMfa = false }: { initialMfa?: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [step, setStep] = useState<"credentials" | "mfa">("credentials");
  const configured = isSupabaseConfigured();
  const [checking, setChecking] = useState(initialMfa && configured);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const frontendBase = (
    process.env.NEXT_PUBLIC_FRONTEND_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    ""
  ).replace(/\/+$/, "");

  function enterConsole() {
    router.replace(ROUTES.admin);
    router.refresh();
  }

  async function beginMfaChallenge(supabase: SupabaseClient): Promise<void> {
    const pinnedFactorId = await findVerifiedTotpFactor(supabase);
    if (!pinnedFactorId) {
      setError(
        "Two-step verification is required for this administrator account, but no authenticator was found. Recover access from the SHONAX account security page first.",
      );
      return;
    }
    setFactorId(pinnedFactorId);
    setStep("mfa");
  }

  // When the console layout redirects an aal1 administrator here, resume the
  // authenticator challenge instead of asking for the password again.
  useEffect(() => {
    if (!initialMfa || !configured) return;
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
          setError(getAuthErrorMessage(assurance.error));
          return;
        }
        if (assurance.data.currentLevel === "aal2") {
          enterConsole();
          return;
        }
        if (assurance.data.nextLevel === "aal2") {
          await beginMfaChallenge(supabase);
        } else {
          enterConsole();
        }
      } catch {
        if (!cancelled) {
          setError("Sign-in is temporarily unavailable. Please try again later.");
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    }

    void resumeChallenge();
    return () => {
      cancelled = true;
    };
    // The resume handshake intentionally runs once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMfa, configured]);

  async function onSubmitCredentials(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const normalizedEmail = email.trim();

    if (!normalizedEmail) {
      setError("Email address is required.");
      return;
    }
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Password is required.");
      return;
    }
    if (!configured) {
      setError(
        "Admin authentication is not configured for this deployment.",
      );
      return;
    }

    setPending(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (signInError) {
        setError(getAuthErrorMessage(signInError));
        return;
      }

      const assurance =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error || !assurance.data) {
        await supabase.auth.signOut();
        setError(
          "We could not verify two-step authentication for this account. Please try again.",
        );
        return;
      }

      if (
        assurance.data.nextLevel === "aal2" &&
        assurance.data.currentLevel !== "aal2"
      ) {
        await beginMfaChallenge(supabase);
        return;
      }

      enterConsole();
    } catch {
      setError("Sign-in is temporarily unavailable. Please try again later.");
    } finally {
      setPending(false);
    }
  }

  async function onSubmitMfa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const normalizedCode = code.replace(/[^0-9]/g, "").slice(0, 6);
    if (normalizedCode.length !== 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    if (!factorId) {
      setError("Your authenticator session expired. Sign in again.");
      setStep("credentials");
      return;
    }
    if (!configured) {
      setError("Admin authentication is not configured for this deployment.");
      return;
    }

    setPending(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code: normalizedCode,
      });
      if (verifyError) {
        setError(getAuthErrorMessage(verifyError));
        return;
      }
      enterConsole();
    } catch {
      setError("Verification is temporarily unavailable. Please try again later.");
    } finally {
      setPending(false);
    }
  }

  async function cancelMfa() {
    setError(null);
    setCode("");
    setFactorId(null);
    setStep("credentials");
    try {
      await getSupabaseBrowserClient().auth.signOut();
    } catch {
      // The session will expire on its own; the form asks for credentials.
    }
  }

  return (
    <>
      {!configured ? (
        <div
          role="alert"
          className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-sm leading-6 text-white/70"
        >
          <p className="font-semibold text-white">
            Admin authentication is not configured
          </p>
          <p className="mt-1">
            Supabase is not configured for this deployment. Set
            NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, then
            redeploy.
          </p>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          aria-live="polite"
          className="mt-6 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-white/80"
        >
          {error}
        </div>
      ) : null}

      {checking ? (
        <div className="mt-6 flex items-center gap-3 text-sm text-white/65">
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-accent"
          />
          Checking two-step verification…
        </div>
      ) : step === "mfa" ? (
        <form className="mt-6" onSubmit={onSubmitMfa} noValidate>
          <div className="space-y-5">
            <p className="text-sm leading-6 text-white/65">
              Enter the 6-digit code from your authenticator app to finish
              signing in.
            </p>
            <TextField
              id="admin-mfa-code"
              name="code"
              type="text"
              label="Authenticator code"
              placeholder="000000"
              autoComplete="one-time-code"
              inputMode="numeric"
              tone="dark"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              disabled={pending || !configured}
              required
            />
            <button
              type="submit"
              disabled={pending || !configured}
              className={buttonClasses("accent", "md", "w-full")}
            >
              {pending ? "Verifying…" : "Verify and enter console"}
            </button>
            <button
              type="button"
              onClick={cancelMfa}
              disabled={pending}
              className="w-full text-center text-xs font-medium text-white/60 hover:text-white disabled:opacity-50"
            >
              Use a different account
            </button>
            <p className="text-center text-xs leading-5 text-white/45">
              Lost your authenticator? Use a backup recovery code from the
              SHONAX account security page before signing in here.
            </p>
          </div>
        </form>
      ) : (
        <form className="mt-6" onSubmit={onSubmitCredentials} noValidate>
          <div className="space-y-5">
            <TextField
              id="admin-email"
              name="email"
              type="email"
              label="Admin email"
              placeholder="admin@company.com"
              autoComplete="username"
              inputMode="email"
              tone="dark"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={pending || !configured}
              required
            />
            <TextField
              id="admin-password"
              name="password"
              type={showPassword ? "text" : "password"}
              label="Password"
              placeholder="Your password"
              autoComplete="current-password"
              tone="dark"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={pending || !configured}
              required
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  disabled={pending}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-white/50 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50"
                >
                  {showPassword ? (
                    <EyeOffIcon className="h-4 w-4" />
                  ) : (
                    <EyeIcon className="h-4 w-4" />
                  )}
                </button>
              }
            />

            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-white/45">
                Administrator accounts are provisioned separately.
              </span>
              {frontendBase ? (
                <Link
                  href={`${frontendBase}/forgot-password`}
                  className="shrink-0 font-medium text-white/65 hover:text-white"
                >
                  Forgot password?
                </Link>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={pending || !configured}
              className={buttonClasses("accent", "md", "w-full")}
            >
              {pending ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink"
                  />
                  Signing in…
                </>
              ) : (
                "Sign in to admin console"
              )}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
