import type { Metadata } from "next";
import { Badge } from "@/components/ui/feedback";
import { ResendVerificationForm } from "@/components/auth/resend-verification-form";
import { MailIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Verify your email",
  description: "Confirm your email address to activate your SHONAX workspace.",
  robots: { index: false, follow: false },
};

export const instant = false;

type VerifyEmailPageProps = {
  searchParams: Promise<{ email?: string }>;
};

export default async function VerifyEmailPage({ searchParams }: VerifyEmailPageProps) {
  const { email } = await searchParams;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
      <div className="max-w-2xl">
        <Badge tone="accent">Email verification</Badge>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.035em] text-brand-text sm:text-4xl">
          Check your inbox.
        </h1>
        <p className="mt-4 text-base leading-8 text-ink/70">
          We sent a verification link to your email address. Open it to confirm
          your account and access your SHONAX dashboard.
        </p>
      </div>

      <div className="mt-10 max-w-md">
        <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-text">
            <MailIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-brand-text">
            Verify your email address
          </h2>
          <p className="mt-2 text-sm leading-7 text-ink/65">
            If you don&apos;t receive the email, check your spam folder or send
            another verification email below.
          </p>
          <div className="mt-6">
            <ResendVerificationForm initialEmail={email ?? ""} />
          </div>
        </div>
      </div>
    </div>
  );
}
