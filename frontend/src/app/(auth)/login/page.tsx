import type { Metadata } from "next";
import { Badge } from "@/components/ui/feedback";
import { LoginForm } from "@/components/auth/login-form";
import { LockIcon } from "@/components/ui/icons";
import { safeRedirectPath } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your SHONAX workspace.",
};

export const instant = false;

const queryErrors: Record<string, string> = {
  configuration:
    "Authentication is not configured for this deployment yet. Add the Supabase environment variables and redeploy.",
  callback:
    "We could not complete that sign-in link. It may have expired or already been used. Please try signing in again.",
  verification:
    "We could not verify that email link. It may have expired or already been used. Sign in or request a new verification email.",
};

type LoginPageProps = {
  searchParams: Promise<{ error?: string; next?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error, next } = await searchParams;
  const initialError = error
    ? (queryErrors[error] ??
      "We could not complete that request. Please try again.")
    : undefined;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
      <div className="max-w-2xl">
        <Badge>User workspace</Badge>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.035em] text-brand sm:text-4xl">
          Welcome back to SHONAX.
        </h1>
        <p className="mt-4 text-base leading-8 text-ink/70">
          Sign in to create payment links, collect payments, and manage your
          records from one clear workspace.
        </p>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div className="order-2 max-w-lg lg:order-1">
          <div className="rounded-3xl border border-line bg-white p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <LockIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">Secure access</p>
                <p className="mt-1 text-sm leading-7 text-ink/65">
                  Your workspace is protected by server-validated Supabase
                  sessions and email verification.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="order-1 w-full max-w-md lg:order-2 lg:ml-auto">
          <LoginForm
            initialError={initialError}
            nextPath={safeRedirectPath(next, "/dashboard")}
          />
        </div>
      </div>
    </div>
  );
}
