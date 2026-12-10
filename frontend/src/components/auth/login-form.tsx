"use client";

import Link from "next/link";
import { useState } from "react";
import { ROUTES } from "@/lib/routes";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";

export function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email address and password to continue.");
      return;
    }
    setError(
      "Sign-in is not connected yet. Authentication will be enabled when the shared backend is configured.",
    );
  }

  return (
    <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-8">
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-brand">
        Welcome back
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink/65">
        Sign in to manage your SHONAX workspace.
      </p>

      <Notice
        tone="warning"
        title="Authentication is not connected yet"
        className="mt-6"
      >
        This is a design-ready sign-in form. No credentials are sent or stored.
      </Notice>

      {error ? (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm text-ink/80"
        >
          {error}
        </div>
      ) : null}

      <form className="mt-6 space-y-5" onSubmit={onSubmit} noValidate>
        <div>
          <label htmlFor="login-email" className="text-sm font-medium text-ink/70">
            Email address
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink shadow-sm outline-none transition-colors placeholder:text-ink/45 focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="login-password" className="text-sm font-medium text-ink/70">
              Password
            </label>
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="text-xs font-medium text-brand hover:text-brand-strong"
              aria-pressed={showPassword}
              aria-controls="login-password"
            >
              {showPassword ? "Hide password" : "Show password"}
            </button>
          </div>
          <input
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
            className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink shadow-sm outline-none transition-colors placeholder:text-ink/45 focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <label className="flex items-center gap-2.5 text-sm text-ink/70">
            <input
              type="checkbox"
              name="remember"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-line text-brand focus:ring-brand/20"
            />
            Remember me
          </label>
          <span
            className="text-sm text-ink/45"
            aria-label="Forgot password is unavailable until authentication is implemented"
            title="Unavailable until authentication is implemented"
          >
            Forgot password? (coming soon)
          </span>
        </div>

        <button type="submit" className={buttonClasses("primary", "md", "w-full")}>
          Sign in
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink/65">
        Don&apos;t have an account?{" "}
        <Link href={ROUTES.signup} className="font-semibold text-brand hover:text-brand-strong">
          Create an account
        </Link>
      </p>
    </div>
  );
}
