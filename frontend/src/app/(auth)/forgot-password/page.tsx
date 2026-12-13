import type { Metadata } from "next";
import { Badge } from "@/components/ui/feedback";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { ShieldCheckIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Forgot password",
  description: "Request a secure password reset link for your SHONAX account.",
};

export const instant = false;

type ForgotPasswordPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function ForgotPasswordPage({
  searchParams,
}: ForgotPasswordPageProps) {
  const { error } = await searchParams;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
      <div className="max-w-2xl">
        <Badge>Account recovery</Badge>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.035em] text-brand-text sm:text-4xl">
          Reset your password.
        </h1>
        <p className="mt-4 text-base leading-8 text-ink/70">
          We&apos;ll email you a secure link so you can choose a new password.
        </p>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div className="order-2 max-w-lg lg:order-1">
          <div className="rounded-3xl border border-line bg-white p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
                <ShieldCheckIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">Secure recovery</p>
                <p className="mt-1 text-sm leading-7 text-ink/65">
                  Reset links are single-use and expire quickly. We never reveal
                  whether an account exists for an email address.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="order-1 w-full max-w-md lg:order-2 lg:ml-auto">
          {error === "expired" ? (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-ink/80"
            >
              That reset link is invalid or has expired. Enter your email below
              to request a new one.
            </div>
          ) : null}
          <ForgotPasswordForm />
        </div>
      </div>
    </div>
  );
}
