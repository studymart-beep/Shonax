import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { PUBLIC_SIGNUP_ROLE } from "@/server/auth/registration-policy";
import { Badge, Notice } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { TextField } from "@/components/ui/form-field";
import { CheckIcon, ShieldCheckIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Create your account",
  description:
    "Create a SHONAX user account. Public registration is limited to the user role; administrator accounts are provisioned separately.",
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
          A focused workspace for managing everyday collection operations. Sign
          up once and keep your work clear, organised and ready for what comes
          next.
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
              only. Administrator accounts are provisioned through a separate,
              server-side process — they cannot be requested from this page.
            </p>
          </div>

          <ul className="mt-6 space-y-3">
            {[
              "One account for your SHONAX workspace",
              "Separate admin console and sign-in",
              "Role checks prepared in the server layer",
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
          <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-brand">
              Get started
            </h2>
            <p className="mt-2 text-sm leading-6 text-ink/65">
              Tell us who you are. Account creation will be enabled once
              authentication is connected.
            </p>

            <Notice
              tone="warning"
              title="Registration is not connected yet"
              className="mt-6"
            >
              This page is a UI placeholder. No account will be created and no
              credentials are stored.
            </Notice>

            <form className="mt-6">
              <fieldset disabled className="space-y-5">
                <TextField
                  id="signup-name"
                  name="name"
                  label="Full name"
                  placeholder="Your full name"
                  autoComplete="name"
                />
                <TextField
                  id="signup-email"
                  name="email"
                  type="email"
                  label="Work email"
                  placeholder="you@company.com"
                  autoComplete="email"
                />
                <TextField
                  id="signup-company"
                  name="company"
                  label="Company"
                  placeholder="Your company"
                  autoComplete="organization"
                />
                <TextField
                  id="signup-password"
                  name="password"
                  type="password"
                  label="Password"
                  placeholder="Choose a password"
                  autoComplete="new-password"
                />
                <button
                  type="submit"
                  className={buttonClasses("primary", "md", "w-full")}
                >
                  Create account
                </button>
              </fieldset>
            </form>

            <p className="mt-6 text-center text-sm text-ink/65">
              Already have an account?{" "}
              <Link
                href={ROUTES.login}
                className="font-semibold text-brand hover:text-brand-strong"
              >
                Sign in
              </Link>
            </p>

            <div className="mt-5 border-t border-line pt-5 text-center text-xs text-ink/65">
              Administrator?{" "}
              <Link
                href={ROUTES.adminLogin}
                className="font-medium text-ink/65 hover:text-brand"
              >
                Use the admin console
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
