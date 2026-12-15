"use client";

import Link from "next/link";
import { ShonaxLogo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/feedback";
import {
  CheckIcon,
  InfoIcon,
  LifeBuoyIcon,
  ShieldCheckIcon,
  WalletIcon,
} from "@/components/ui/icons";
import { ROUTES } from "@/lib/routes";

export function AboutPage() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-ink">About SHONAX</h2>
        <p className="mt-1 text-xs leading-5 text-ink/60">
          SHONAX brings payment links, collections, customers and payment
          records into one focused workspace.
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-ivory/40 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <ShonaxLogo size="lg" />
          <Badge tone="neutral">Version 0.1.0</Badge>
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-ink/65">
          Manage your payment links, collect payments online, track customers
          and review payment records in one place. This workspace is the
          customer-facing SHONAX dashboard.
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-white p-4">
          <dt className="flex items-center gap-2 text-sm font-semibold text-ink">
            <WalletIcon className="h-4 w-4 text-brand-text" />
            Payments
          </dt>
          <dd className="mt-2 text-xs leading-6 text-ink/60">
            Create shareable payment links, collect payments and track
            settlements in one place.
          </dd>
        </div>
        <div className="rounded-2xl border border-line bg-white p-4">
          <dt className="flex items-center gap-2 text-sm font-semibold text-ink">
            <ShieldCheckIcon className="h-4 w-4 text-brand-text" />
            Account security
          </dt>
          <dd className="mt-2 text-xs leading-6 text-ink/60">
            Secure sign-in, email verification and two-step verification
            protect access to your workspace. Only you can see your records.
          </dd>
        </div>
        <div className="rounded-2xl border border-line bg-white p-4">
          <dt className="flex items-center gap-2 text-sm font-semibold text-ink">
            <CheckIcon className="h-4 w-4 text-brand-text" />
            Verified records
          </dt>
          <dd className="mt-2 text-xs leading-6 text-ink/60">
            Dashboard amounts and reports are based on verified payment records.
            Empty states are shown instead of sample transactions.
          </dd>
        </div>
        <div className="rounded-2xl border border-line bg-white p-4">
          <dt className="flex items-center gap-2 text-sm font-semibold text-ink">
            <InfoIcon className="h-4 w-4 text-brand-text" />
            Your settlement share
          </dt>
          <dd className="mt-2 text-xs leading-6 text-ink/60">
            You receive 99% of each successful payment amount. The Paystack
            processing fee is paid by the customer on top of that amount and is
            never deducted from your share.
          </dd>
        </div>
      </dl>

      <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
            <LifeBuoyIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-ink">Help & support</h3>
            <p className="mt-1 text-xs leading-6 text-ink/60">
              Review workspace guidance and common account questions.
            </p>
            <Link
              href={ROUTES.dashboardHelp}
              className="mt-2 inline-flex text-sm font-semibold text-brand-text hover:text-brand-text-strong"
            >
              Visit help center
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
