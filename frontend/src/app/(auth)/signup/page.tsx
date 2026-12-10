import type { Metadata } from "next";
import { PUBLIC_SIGNUP_ROLE } from "@shonax/backend/auth/registration-policy";
import { Badge } from "@/components/ui/feedback";
import { SignupForm } from "@/components/auth/signup-form";
import { CheckIcon, ShieldCheckIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Create your account",
  description:
    "Create a SHONAX user account. Public registration is limited to the user role.",
};

export default function SignupPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
      <div className="max-w-2xl">
        <Badge tone="accent">User registration</Badge>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.035em] text-brand sm:text-4xl">
          Create your SHONAX account.
        </h1>
        <p className="mt-4 text-base leading-8 text-ink/70">
          Set up your workspace to create payment links, collect payments, and
          manage records in one place.
        </p>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div className="order-2 max-w-lg lg:order-1">
          <div className="rounded-3xl bg-brand p-6 text-white">
            <ShieldCheckIcon className="h-6 w-6 text-accent" />
            <p className="mt-4 text-base font-semibold">
              Public registration is user-only.
            </p>
            <p className="mt-2 text-sm leading-7 text-white/65">
              New public accounts are assigned the {PUBLIC_SIGNUP_ROLE} role
              only. Privileged accounts are provisioned through a separate,
              server-side process — they cannot be requested from this page.
            </p>
          </div>

          <ul className="mt-6 space-y-3">
            {[
              "Create and share payment links",
              "Collect payments from customers without requiring them to register",
              "Track payment records and download reports (when connected)",
            ].map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-sm text-ink/70"
              >
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="order-1 w-full max-w-md lg:order-2 lg:ml-auto">
          <SignupForm />
        </div>
      </div>
    </div>
  );
}
