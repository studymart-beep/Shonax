import type { Metadata } from "next";
import { AuthBrandPanel } from "@/components/auth/auth-brand-panel";
import { LoginForm } from "@/components/auth/login-form";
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
  searchParams: Promise<{ error?: string; next?: string; mfa?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error, next, mfa } = searchParams ? await searchParams : {};
  const initialError = error
    ? (queryErrors[error] ??
      "We could not complete that request. Please try again.")
    : undefined;

  return (
    <div className="mx-auto w-full max-w-7xl px-5 pb-16 pt-8 sm:px-8 lg:pb-20 lg:pt-12">
      <div className="grid items-stretch gap-6 lg:grid-cols-[0.95fr_1.05fr] xl:gap-10">
        <div className="order-2 lg:order-1">
          <AuthBrandPanel variant="login" />
        </div>

        <div className="order-1 w-full lg:order-2">
          <LoginForm
            initialError={initialError}
            initialMfa={mfa === "1"}
            nextPath={safeRedirectPath(next, "/dashboard")}
          />
        </div>
      </div>
    </div>
  );
}
