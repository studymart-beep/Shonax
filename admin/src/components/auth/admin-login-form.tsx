"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AuthError } from "@supabase/supabase-js";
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

  return "We could not complete that request. Please check your details and try again.";
}

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const configured = isSupabaseConfigured();
  const frontendBase = (
    process.env.NEXT_PUBLIC_FRONTEND_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    ""
  ).replace(/\/+$/, "");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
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

      router.replace(ROUTES.admin);
      router.refresh();
    } catch {
      setError("Sign-in is temporarily unavailable. Please try again later.");
    } finally {
      setPending(false);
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

      <form className="mt-6" onSubmit={onSubmit} noValidate>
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
    </>
  );
}
