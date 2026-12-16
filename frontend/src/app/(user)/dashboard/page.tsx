import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/ui/feedback";
import {
  BarChartIcon,
  CheckIcon,
  CreditCardIcon,
  LinkIcon,
  ShieldCheckIcon,
  UsersIcon,
  WalletIcon,
} from "@/components/ui/icons";
import { ProfileSummary } from "@/components/dashboard/profile-summary";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { RecentTransactions } from "@/components/dashboard/recent-transactions";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { StatCard } from "@/components/dashboard/stat-card";
import { PeriodSelect } from "@/components/dashboard/period-select";
import { ROUTES } from "@/lib/routes";
import { formatMinorCurrency } from "@/lib/dashboard/format";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import {
  eligibleAttemptCount,
  resolveSalesPeriod,
  salesPeriodLabel,
  seriesForPeriod,
  successRatePercent,
} from "@/lib/dashboard/metrics";
import {
  EMPTY_REVENUE_SERIES,
  getDashboardPaymentData,
} from "@/lib/dashboard/payments";
import { isEmailVerified, requireVerifiedUser } from "@/lib/supabase/auth";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { getPayoutSummary } from "@/lib/api/resources";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your SHONAX workspace overview.",
  robots: { index: false, follow: false },
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string | string[] }>;
}) {
  const [user, profile, format, resolvedSearchParams, paymentData, payoutSummary] =
    await Promise.all([
      requireVerifiedUser(),
      getCurrentProfile(),
      getDisplayFormat(),
      searchParams,
      getDashboardPaymentData(),
      getPayoutSummary(),
    ]);
  const period = resolveSalesPeriod(resolvedSearchParams.period);

  const summary = paymentData.state === "ready" ? paymentData.summary : null;
  const series =
    paymentData.state === "ready" ? paymentData.series : EMPTY_REVENUE_SERIES;
  const { range, points } = seriesForPeriod(series, period);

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

  const totalLinks = summary?.paymentLinkCount ?? null;
  const totalCustomers = summary?.customerCount ?? null;
  const totalTransactions = summary?.transactionCount ?? null;
  const attempts = summary ? eligibleAttemptCount(summary) : 0;
  const rate = summary ? successRatePercent(summary) : null;

  const payoutTotals = payoutSummary.ok ? payoutSummary.data.totals : null;
  const ngnPayoutTotals =
    payoutTotals?.filter((row) => row.currency === "NGN") ?? null;
  const settledPayoutMinor = ngnPayoutTotals
    ? ngnPayoutTotals
        .filter((row) => row.status === "paid")
        .reduce((sum, row) => sum + row.amountMinor, 0)
    : null;
  const settledPayoutCount = ngnPayoutTotals
    ? ngnPayoutTotals
        .filter((row) => row.status === "paid")
        .reduce((sum, row) => sum + row.count, 0)
    : 0;
  const pendingPayoutMinor = ngnPayoutTotals
    ? ngnPayoutTotals
        .filter((row) => row.status === "pending" || row.status === "processing")
        .reduce((sum, row) => sum + row.amountMinor, 0)
    : null;

  const formatCount = (value: number | null) =>
    value === null ? null : value.toLocaleString(format.language ?? "en");

  return (
    <div className="min-w-0 max-w-full space-y-5">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="min-w-0 break-words text-2xl font-bold tracking-[-0.02em] text-ink sm:text-3xl">
            Welcome back, {firstName}!
          </h1>
          <p className="mt-1 text-sm text-ink/60">
            Here&apos;s what&apos;s happening with your account.
          </p>
        </div>
        <PeriodSelect value={period} id="sales-period-welcome" />
      </div>

      {paymentData.state === "unavailable" ? (
        <Notice tone="warning" title="Payment data unavailable">
          {paymentData.reason} No figures, sample transactions or demo customers
          are invented. Your profile, security settings and workspace navigation
          are fully available.
        </Notice>
      ) : null}

      <section aria-labelledby="metrics-heading">
        <h2 id="metrics-heading" className="sr-only">
          Workspace metrics
        </h2>
        <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard
            label="Total Links"
            value={formatCount(totalLinks)}
            note={
              summary
                ? `${summary.activeLinkCount.toLocaleString(format.language ?? "en")} active now`
                : "Payment links you have created"
            }
            icon={LinkIcon}
            tone="green"
            pending={totalLinks === null}
          />
          <StatCard
            label="Total Revenue"
            value={
              summary
                ? formatMinorCurrency(summary.revenueMinor, summary.currency, format)
                : null
            }
            note={
              summary
                ? `Successful payments · ${summary.currency.toUpperCase()}`
                : "Temporarily unavailable"
            }
            icon={BarChartIcon}
            tone="green"
            pending={!summary}
            sparkValues={
              summary ? series.daily.map((point) => point.amountMinor) : undefined
            }
          />
          <StatCard
            label="Total Transactions"
            value={formatCount(totalTransactions)}
            note="All recorded payment attempts"
            icon={CreditCardIcon}
            tone="blue"
            pending={totalTransactions === null}
          />
          <StatCard
            label="Active Customers"
            value={formatCount(totalCustomers)}
            note="Customers who have paid you"
            icon={UsersIcon}
            tone="peach"
            pending={totalCustomers === null}
          />

          <Link
            href={ROUTES.dashboardPayouts}
            className="col-span-2 block min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:col-span-1 lg:col-span-2"
          >
            <StatCard
              label="Payout"
              value={
                settledPayoutMinor !== null
                  ? formatMinorCurrency(settledPayoutMinor, "NGN", format)
                  : null
              }
              note={
                settledPayoutMinor === null
                  ? "Payout history unavailable"
                  : pendingPayoutMinor && pendingPayoutMinor > 0
                    ? `${formatMinorCurrency(pendingPayoutMinor, "NGN", format)} pending settlement`
                    : settledPayoutCount > 0
                      ? `${settledPayoutCount} settled payout${settledPayoutCount === 1 ? "" : "s"}`
                      : "No payouts yet · view payout details"
              }
              icon={WalletIcon}
              tone="purple"
              pending={settledPayoutMinor === null}
              className="h-full"
            />
          </Link>

          <div className="col-span-2 flex min-w-0 items-center gap-4 rounded-2xl bg-[#F0E9FA] fixed-light p-4 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] sm:p-5 lg:col-span-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7C3AED] text-on-brand">
              <CheckIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#7C3AED]">Success Rate</p>
              <p className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums sm:text-[1.7rem]">
                {rate === null ? (
                  <span aria-label="Not available yet" title="Not available yet">
                    &mdash;
                  </span>
                ) : (
                  `${rate.toFixed(1)}%`
                )}
              </p>
              <p className="mt-0.5 text-[11px] leading-5 text-ink/60">
                {summary
                  ? attempts > 0
                    ? `${summary.successfulCount.toLocaleString(format.language ?? "en")} successful of ${attempts.toLocaleString(format.language ?? "en")} attempts (${summary.currency.toUpperCase()} payments)`
                    : "No payment attempts recorded yet"
                  : "Temporarily unavailable"}
              </p>
            </div>
          </div>
        </div>
      </section>

      <RevenueChart
        points={points}
        range={range}
        periodLabel={salesPeriodLabel(period)}
        currency={summary?.currency ?? ""}
        available={paymentData.state === "ready"}
        emptyMessage={
          paymentData.state === "unavailable"
            ? paymentData.reason
            : "Verified payments will appear here once they are recorded."
        }
        headerAction={<PeriodSelect value={period} id="sales-period-chart" />}
        format={format}
      />

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[1.55fr_1fr]">
        <RecentTransactions
          transactions={
            paymentData.state === "ready" ? paymentData.transactions : []
          }
          available={paymentData.state === "ready"}
          reason={
            paymentData.state === "unavailable" ? paymentData.reason : undefined
          }
          format={format}
        />

        <div className="space-y-5">
          <QuickActions />
          <ProfileSummary
            profile={profile}
            displayName={displayName}
            email={email}
            emailVerified={emailVerified}
          />
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-white px-4 py-3 text-xs leading-5 text-ink/60">
        <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-text" />
        <p>
          Only your own profile and records are accessible to this account.
          SHONAX checks your access before showing any of your information.{" "}
          <Link
            href={ROUTES.dashboardSettings}
            className="font-semibold text-brand-text hover:text-brand-text-strong"
          >
            Review account settings
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
