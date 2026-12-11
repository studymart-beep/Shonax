import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Notice } from "@/components/ui/feedback";
import {
  AlertTriangleIcon,
  ClockIcon,
  CreditCardIcon,
  LinkIcon,
  ShieldCheckIcon,
  WalletIcon,
} from "@/components/ui/icons";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { ProfileSummary } from "@/components/dashboard/profile-summary";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { RecentTransactions } from "@/components/dashboard/recent-transactions";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { StatCard } from "@/components/dashboard/stat-card";
import { ROUTES } from "@/lib/routes";
import { formatMinorCurrency } from "@/lib/dashboard/format";
import {
  EMPTY_REVENUE_SERIES,
  getDashboardPaymentData,
} from "@/lib/dashboard/payments";
import { isEmailVerified, requireVerifiedUser } from "@/lib/supabase/auth";
import { getCurrentProfile } from "@/lib/supabase/profile";

export const metadata: Metadata = {
  title: "Overview",
  description: "Your SHONAX workspace overview.",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const user = await requireVerifiedUser();
  const profile = await getCurrentProfile();
  const paymentData = await getDashboardPaymentData();

  const summary = paymentData.state === "ready" ? paymentData.summary : null;
  const displayName =
    profile?.full_name ||
    (typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : null) ||
    user.email?.split("@")[0] ||
    "there";
  const firstName = displayName.trim().split(/\s+/)[0] || "there";
  const email = user.email ?? profile?.email ?? "";
  const emailVerified = isEmailVerified(user);

  const stats = [
    {
      label: "Total revenue",
      value: summary
        ? formatMinorCurrency(summary.revenueMinor, summary.currency)
        : null,
      note: summary
        ? "Verified collected revenue"
        : "Awaiting payment integration",
      icon: WalletIcon,
    },
    {
      label: "Successful payments",
      value: summary ? String(summary.successfulCount) : null,
      note: summary ? "Completed collections" : "Awaiting payment integration",
      icon: CreditCardIcon,
    },
    {
      label: "Pending payments",
      value: summary ? String(summary.pendingCount) : null,
      note: summary ? "Awaiting confirmation" : "Awaiting payment integration",
      icon: ClockIcon,
    },
    {
      label: "Failed payments",
      value: summary ? String(summary.failedCount) : null,
      note: summary ? "Unsuccessful attempts" : "Awaiting payment integration",
      icon: AlertTriangleIcon,
    },
    {
      label: "Active payment links",
      value: summary ? String(summary.activeLinkCount) : null,
      note: summary ? "Currently collectable" : "Awaiting payment integration",
      icon: LinkIcon,
    },
  ];

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        eyebrow="Workspace overview"
        title={`Welcome, ${firstName}.`}
        description="A clear view of your collections, payment records and account readiness. Only verified data from your own account is shown."
        badge={<Badge tone="neutral">Email verified</Badge>}
      />

      {paymentData.state === "unavailable" ? (
        <Notice tone="warning" title="Payment integration pending">
          {paymentData.reason} No figures, sample transactions or demo customers
          are invented. Your profile, security settings and workspace navigation
          are fully available.
        </Notice>
      ) : null}

      <section aria-labelledby="metrics-heading">
        <h2 id="metrics-heading" className="sr-only">
          Workspace metrics
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
          {stats.map((stat, index) => (
            <StatCard
              key={stat.label}
              label={stat.label}
              value={stat.value}
              note={stat.note}
              icon={stat.icon}
              pending={!summary}
              className={
                index === stats.length - 1
                  ? "col-span-2 sm:col-span-1"
                  : undefined
              }
            />
          ))}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <RevenueChart
          series={
            paymentData.state === "ready"
              ? paymentData.series
              : EMPTY_REVENUE_SERIES
          }
          currency={
            paymentData.state === "ready" ? paymentData.summary.currency : ""
          }
          available={paymentData.state === "ready"}
          emptyMessage={
            paymentData.state === "unavailable"
              ? paymentData.reason
              : "Verified payments will appear here once they are recorded."
          }
        />

        <ProfileSummary
          profile={profile}
          displayName={displayName}
          email={email}
          emailVerified={emailVerified}
        />
      </div>

      <QuickActions />

      <RecentTransactions
        transactions={
          paymentData.state === "ready" ? paymentData.transactions : []
        }
        available={paymentData.state === "ready"}
        reason={
          paymentData.state === "unavailable" ? paymentData.reason : undefined
        }
      />

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-white px-4 py-3 text-xs leading-5 text-ink/60">
        <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <p>
          Only your own profile and records are accessible to this account. Row
          Level Security on the shared Supabase project enforces this access.{" "}
          <Link
            href={ROUTES.dashboardSettings}
            className="font-semibold text-brand hover:text-brand-strong"
          >
            Review account settings
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
