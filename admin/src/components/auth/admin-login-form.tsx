"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AuthError } from "@supabase/supabase-js";
import { ROUTES } from "@/lib/routes";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { buttonClasses } from "@/components/ui/button";
import { TextField } from "@/components/ui/form-field";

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
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const configured = isSupabaseConfigured();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError("Email address is required.");
      return;
    }
    if (!password) {
      setError("Password is required.");
      return;
    }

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

      router.push(ROUTES.admin);
      router.refresh();
    } catch {
      setError(
        "Sign-in is temporarily unavailable. Please try again later.",
      );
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
            tone="dark"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={pending || !configured}
            required
          />
          <TextField
            id="admin-password"
            name="password"
            type="password"
            label="Password"
            placeholder="Your password"
            autoComplete="current-password"
            tone="dark"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={pending || !configured}
            required
          />
          <button
            type="submit"
            disabled={pending || !configured}
            className={buttonClasses("accent", "md", "w-full")}
          >
            {pending ? "Signing in…" : "Sign in to admin console"}
          </button>
        </div>
      </form>
    </>
  );
}
