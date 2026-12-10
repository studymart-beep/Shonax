import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { Badge, Notice } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { TextField } from "@/components/ui/form-field";
import { ArrowUpRightIcon, KeyRoundIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to the SHONAX user workspace.",
};

export default function LoginPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
      <div className="max-w-2xl">
        <Badge>User workspace</Badge>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.035em] text-brand sm:text-4xl">
          Welcome back to your workspace.
        </h1>
        <p className="mt-4 text-base leading-8 text-ink/70">
          Sign in to manage your SHONAX collections, customers and account
          settings from one clear, mobile-friendly workspace.
        </p>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div className="order-2 max-w-lg lg:order-1">
          <div className="rounded-3xl border border-line bg-white p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <KeyRoundIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">Administrator?</p>
                <p className="text-xs text-ink/65">
                  Admin access has its own sign-in.
                </p>
              </div>
            </div>
            <Link
              href={ROUTES.adminLogin}
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-brand-strong"
            >
              Open admin sign in
              <ArrowUpRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="order-1 w-full max-w-md lg:order-2 lg:ml-auto">
          <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-brand">
              Sign in
            </h2>
            <p className="mt-2 text-sm leading-6 text-ink/65">
              Use the email and password linked to your SHONAX workspace.
            </p>

            <Notice
              tone="warning"
              title="Authentication is not connected yet"
              className="mt-6"
            >
              This page is a UI placeholder. There is no working sign-in, and no
              credentials are processed.
            </Notice>

            <form className="mt-6">
              <fieldset disabled className="space-y-5">
                <TextField
                  id="login-email"
                  name="email"
                  type="email"
                  label="Email"
                  placeholder="you@company.com"
                  autoComplete="email"
                />
                <TextField
                  id="login-password"
                  name="password"
                  type="password"
                  label="Password"
                  placeholder="Your password"
                  autoComplete="current-password"
                />
                <button
                  type="submit"
                  className={buttonClasses("primary", "md", "w-full")}
                >
                  Sign in
                </button>
              </fieldset>
            </form>

            <p className="mt-6 text-center text-sm text-ink/65">
              New to SHONAX?{" "}
              <Link
                href={ROUTES.signup}
                className="font-semibold text-brand hover:text-brand-strong"
              >
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
