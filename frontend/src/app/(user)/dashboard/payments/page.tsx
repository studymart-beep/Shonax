import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/ui/feedback";
import {
  ArrowRightIcon,
  BarChartIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  CreditCardIcon,
  ShieldCheckIcon,
  WalletIcon,
  XIcon,
} from "@/components/ui/icons";
import { RecentTransactions } from "@/components/dashboard/recent-transactions";
import { buttonClasses } from "@/components/ui/button";
import { listTransactions } from "@/lib/api/resources";
import { formatMinorCurrency } from "@/lib/dashboard/format";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import {
  getDashboardPaymentData,
  getDashboardSummaryData,
  mapTransaction,
} from "@/lib/dashboard/payments";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Payments",
  description: "Collect payments and track your SHONAX transactions.",
  robots: { index: false, follow: false },
};

function SummaryCard({
  label,
  value,
  icon,
  iconClassName,
}: {
  label: string;
  value: string | null;
  icon: React.ReactNode;
  iconClassName: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white px-3 py-4 text-center shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] sm:p-5">
      <span
        className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full ${iconClassName}`}
      >
        {icon}
      </span>
      <p className="mt-3 break-words text-xl font-bold tracking-[-0.02em] text-ink tabular-nums sm:text-2xl">
        {value ?? "—"}
      </p>
      <p className="mt-1 text-xs font-medium leading-5 text-ink/60">{label}</p>
    </div>
  );
}

export default async function PaymentsPage() {
  const [, format, summaryData, transactionsResult] = await Promise.all([
    requireVerifiedUser(),
    getDisplayFormat(),
    getDashboardSummaryData(),
    listTransactions({ limit: 8, offset: 0 }),
  ]);

  const summary = summaryData.state === "ready" ? summaryData.summary : null;
  let transactions = transactionsResult.ok
    ? transactionsResult.data.map(mapTransaction)
    : [];
  let transactionsAvailable = transactionsResult.ok;

  if (!transactionsResult.ok) {
    // Preserve the old graceful fallback: the dashboard overview already
    // carries a recent transaction preview, so a failing list endpoint does
    // not leave the page empty.
    const fallback = await getDashboardPaymentData();
    if (fallback.state === "ready") {
      transactions = fallback.transactions;
      transactionsAvailable = true;
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3.5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#DFF3E4] fixed-light text-brand-text">
          <CreditCardIcon className="h-7 w-7" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-ink">
            Payments
          </h1>
          <p className="mt-0.5 text-sm text-ink/60">
            Collect payments and track your transactions.
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-3xl bg-[#E9F7EE] fixed-light p-5 sm:p-6">
        <div className="flex items-center gap-4 sm:gap-6">
          <div
            aria-hidden="true"
            className="hidden w-28 shrink-0 rotate-[-4deg] rounded-[1.4rem] border-2 border-brand bg-white p-3 text-center shadow-[0_20px_40px_-24px_rgba(16,61,50,0.5)] min-[420px]:block sm:w-32"
          >
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#1F9D55] text-on-brand">
              <CheckIcon className="h-5 w-5" />
            </span>
            <p className="mt-2 text-xs font-bold leading-4 text-ink">
              Ready to
              <br />
              Collect
            </p>
            <div className="mx-auto mt-2 h-2 w-4/5 rounded-full bg-line" />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold tracking-[-0.02em] text-ink">
              Collect a Payment
            </h2>
            <p className="mt-1.5 max-w-md text-sm leading-6 text-ink/65">
              Share a payment link from Links to receive money. Customers pay
              securely at checkout — card, bank transfer and other options are
              chosen by the customer.
            </p>
            <Link
              href={ROUTES.dashboardPaymentLinks}
              className={buttonClasses("accent", "md", "mt-4")}
            >
              <CreditCardIcon className="h-4 w-4" />
              View payment links
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {summaryData.state === "unavailable" ? (
        <Notice tone="warning" title="Payment summary unavailable">
          {summaryData.reason} No sample figures are substituted.
        </Notice>
      ) : null}

      <section aria-labelledby="payment-summary-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="payment-summary-heading"
            className="flex items-center gap-2 text-base font-bold text-ink"
          >
            <BarChartIcon className="h-5 w-5 text-brand-text" />
            Payment Activity Summary
          </h2>
          <Link
            href={ROUTES.dashboardTransactions}
            className="inline-flex items-center gap-0.5 text-sm font-semibold text-brand-text hover:text-brand-text-strong"
          >
            View All
            <ChevronRightIcon className="h-4 w-4" />
          </Link>
        </div>

        {summary ? (
          <p className="mt-1.5 text-xs text-ink/55">
            Counts cover successful, pending and failed payments. The amount is
            your 99% share of successful payments in your payout currency (
            {summary.currency.toUpperCase()}).
          </p>
        ) : null}

        <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <SummaryCard
            label="Successful Payments"
            value={summary ? summary.successfulCount.toLocaleString("en") : null}
            icon={<CheckIcon className="h-5 w-5" />}
            iconClassName="bg-[#1F9D55] text-on-brand"
          />
          <SummaryCard
            label="Pending Payments"
            value={summary ? summary.pendingCount.toLocaleString("en") : null}
            icon={<ClockIcon className="h-5 w-5" />}
            iconClassName="bg-accent text-on-brand"
          />
          <SummaryCard
            label="Failed Payments"
            value={summary ? summary.failedCount.toLocaleString("en") : null}
            icon={<XIcon className="h-5 w-5" />}
            iconClassName="bg-[#E5484D] text-on-brand"
          />
          <SummaryCard
            label="Your Earnings"
            value={
              summary
                ? formatMinorCurrency(summary.revenueMinor, summary.currency, format)
                : null
            }
            icon={<WalletIcon className="h-5 w-5" />}
            iconClassName="bg-[#CBEED6] fixed-light text-brand-text"
          />
        </div>
      </section>

      <RecentTransactions
        transactions={transactions}
        available={transactionsAvailable}
        reason={
          transactionsAvailable
            ? undefined
            : "Your payment records are temporarily unavailable. Please try again later."
        }
        format={format}
      />

      <Link
        href={ROUTES.dashboardHelp}
        className="group flex items-center gap-3.5 rounded-2xl bg-[#E3F4E8] fixed-light p-4 transition-colors hover:bg-[#D6EFDf] fixed-light sm:p-5"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1F9D55] text-on-brand">
          <ShieldCheckIcon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-ink">Secure &amp; Reliable</span>
          <span className="mt-0.5 block text-xs leading-5 text-ink/60">
            Your payments are protected with industry-standard security.
          </span>
        </span>
        <ChevronRightIcon className="h-5 w-5 shrink-0 text-brand-text transition-colors group-hover:text-brand-text-strong" />
      </Link>
    </div>
  );
}
