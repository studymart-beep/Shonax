import type { Metadata } from "next";
import { Badge } from "@/components/ui/feedback";
import { LoginForm } from "@/components/auth/login-form";
import { LockIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your SHONAX workspace.",
};

export default function LoginPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
      <div className="max-w-2xl">
        <Badge>User workspace</Badge>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.035em] text-brand sm:text-4xl">
          Sign in to SHONAX.
        </h1>
        <p className="mt-4 text-base leading-8 text-ink/70">
          Manage payment links, collections, customers, and records from one
          clear workspace.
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
                  User access is protected by server-side role and session checks
                  when authentication is connected.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="order-1 w-full max-w-md lg:order-2 lg:ml-auto">
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
