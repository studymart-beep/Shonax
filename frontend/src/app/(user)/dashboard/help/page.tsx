import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { Badge } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import {
  ChevronDownIcon,
  LifeBuoyIcon,
  MailIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Help & Support",
  description: "Guidance for your SHONAX workspace and account.",
  robots: { index: false, follow: false },
};

const faqs: { question: string; answer: ReactNode }[] = [
  {
    question: "Why don't I see revenue, payments or transactions?",
    answer:
      "Payment tables and a payment provider are not connected yet. SHONAX shows an honest empty state instead of sample transactions or invented totals. These figures will appear only after verified payment records exist.",
  },
  {
    question: "How do I update my profile?",
    answer: (
      <>
        Open{" "}
        <Link
          href={ROUTES.dashboardSettings}
          className="font-semibold text-brand-text hover:text-brand-text-strong"
        >
          Settings
        </Link>{" "}
        to update your full name, phone number and business name. Email and
        account type are read-only because they are controlled by your account.
      </>
    ),
  },
  {
    question: "How do I change my password?",
    answer: (
      <>
        In{" "}
        <Link
          href={ROUTES.dashboardSettings}
          className="font-semibold text-brand-text hover:text-brand-text-strong"
        >
          Settings
        </Link>
        , use “Send password reset link” under Password &amp; security. The link
        is single-use, expires quickly and is sent to your account email.
      </>
    ),
  },
  {
    question: "How is my email verification handled?",
    answer:
      "Your dashboard is protected by server-side verification. If your email is not confirmed, the workspace redirects you to the verification screen before any protected content is rendered.",
  },
  {
    question: "Why are some sections marked “Coming soon”?",
    answer:
      "Payment links, transactions, customers, payouts and reports depend on payment tables and a provider connection that are separate development milestones. Their navigation entries are real, but the pages clearly state what is still required.",
  },
  {
    question: "Who can see my profile and records?",
    answer:
      "Only your own authenticated account. Supabase Row Level Security restricts profile access to your own row, and every dashboard route validates your session and email verification on the server.",
  },
  {
    question: "Can I delete my account here?",
    answer:
      "Account deletion is not available in this workspace yet. It requires an explicit confirmation workflow and backend support, so no deletion action is exposed.",
  },
];

export default async function HelpPage() {
  const user = await requireVerifiedUser();
  const email = user.email ?? "";

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Help & Support"
        description="Guidance for your account, security and the parts of the workspace that are still being built."
        breadcrumbs={[{ label: "Help & Support" }]}
        badge={<Badge tone="accent">Support channel pending</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-[1.4fr_0.9fr]">
        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
              <LifeBuoyIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-ink">
                Common questions
              </h2>
              <p className="mt-0.5 text-xs text-ink/55">
                Answers based on the current workspace functionality.
              </p>
            </div>
          </div>

          <div className="mt-4 divide-y divide-line">
            {faqs.map((faq) => (
              <details key={faq.question} className="group py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  <span>{faq.question}</span>
                  <ChevronDownIcon className="h-4 w-4 shrink-0 text-ink/40 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-2 text-sm leading-7 text-ink/65">
                  {faq.answer}
                </div>
              </details>
            ))}
          </div>
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="text-base font-semibold text-ink">Quick links</h2>
            <div className="mt-4 grid gap-2">
              <Link
                href={ROUTES.dashboard}
                className={buttonClasses("primary", "sm", "w-full")}
              >
                Back to overview
              </Link>
              <Link
                href={ROUTES.dashboardSettings}
                className={buttonClasses("secondary", "sm", "w-full")}
              >
                Account settings
              </Link>
              <Link
                href={ROUTES.forgotPassword}
                className={buttonClasses("ghost", "sm", "w-full")}
              >
                Password recovery
              </Link>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
                <MailIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Support channel
                </h2>
                <p className="mt-1 text-xs leading-6 text-ink/60">
                  A dedicated support inbox is not connected yet, so this page
                  does not show a contact address or support form that would
                  not reach anyone.
                </p>
                {email ? (
                  <p className="mt-3 text-[11px] leading-5 text-ink/60">
                    Signed in as{" "}
                    <span className="font-medium text-ink/75">{email}</span>
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
                <ShieldCheckIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Account security
                </h2>
                <p className="mt-1 text-xs leading-6 text-ink/60">
                  Profile and session controls remain available while payment
                  features are being built. Your session is validated by the
                  server on every protected request.
                </p>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
