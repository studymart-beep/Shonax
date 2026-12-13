import type { Metadata } from "next";
import { Badge } from "@/components/ui/feedback";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { io } from "next/cache";
import { getVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Set a new password",
  description: "Choose a new password for your SHONAX account.",
  robots: { index: false, follow: false },
};

export const instant = false;

export default async function ResetPasswordPage() {
  await io();
  const user = await getVerifiedUser();

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
      <div className="max-w-2xl">
        <Badge>Account recovery</Badge>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.035em] text-brand-text sm:text-4xl">
          Set a new password.
        </h1>
        <p className="mt-4 text-base leading-8 text-ink/70">
          Choose a strong password. Your recovery link must still be valid.
        </p>
      </div>

      <div className="mt-10 w-full max-w-md lg:ml-auto">
        <ResetPasswordForm hasSession={Boolean(user)} />
      </div>
    </div>
  );
}
