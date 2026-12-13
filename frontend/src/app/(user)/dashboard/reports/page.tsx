import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Notice } from "@/components/ui/feedback";
import { BarChartIcon, DownloadIcon } from "@/components/ui/icons";
import { getReportSummary } from "@/lib/api/resources";
import { formatDashboardDate, formatMinorCurrency } from "@/lib/dashboard/format";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import { resolveReportRange } from "@/lib/dashboard/report-range";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Reports & Exports",
  description: "Download financial reports for your SHONAX account.",
  robots: { index: false, follow: false },
};

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <p className="text-xs font-medium text-ink/60">{label}</p>
      <p className="mt-2 break-words text-2xl font-semibold tracking-[-0.03em] text-brand-text tabular-nums">
        {value}
      </p>
      <p className="mt-1 text-[11px] leading-5 text-ink/55">{note}</p>
    </div>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await requireVerifiedUser();
  const format = await getDisplayFormat();
  const [params, report] = await Promise.all([
    searchParams,
    searchParams.then((value) =>
      getReportSummary(resolveReportRange({ from: value.from, to: value.to })),
    ),
  ]);
  const range = resolveReportRange({ from: params.from, to: params.to });
  const data = report.ok ? report.data : null;
  const exportHref = `/dashboard/reports/export?from=${range.fromDate}&to=${range.toDate}`;

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Reports & Exports"
        description="Download clear financial reports from your verified payment history."
        breadcrumbs={[{ label: "Reports & Exports" }]}
        badge={
          data ? (
            <Badge tone="neutral">Verified data</Badge>
          ) : (
            <Badge tone="accent">Unavailable</Badge>
          )
        }
        actions={
          data ? (
            <a href={exportHref} className={buttonClasses("primary", "sm")}>
              <DownloadIcon className="h-4 w-4" />
              Export CSV
            </a>
          ) : null
        }
      />

      <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
            <BarChartIcon className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-ink">Reporting period</h2>
            <p className="mt-0.5 text-xs text-ink/55">
              Choose a date range. Amounts use integer minor currency units on
              the API and are formatted for display here.
            </p>
          </div>
        </div>

        <form method="get" className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label htmlFor="report-from" className="text-sm font-medium text-ink/70">
              From
            </label>
            <input
              id="report-from"
              name="from"
              type="date"
              defaultValue={range.fromDate}
              className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </div>
          <div>
            <label htmlFor="report-to" className="text-sm font-medium text-ink/70">
              To
            </label>
            <input
              id="report-to"
              name="to"
              type="date"
              defaultValue={range.toDate}
              className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </div>
          <button type="submit" className={buttonClasses("secondary", "md")}>
            Apply range
          </button>
        </form>
      </section>

      {!report.ok ? (
        <Notice tone="warning" title="Report data is unavailable">
          {report.reason === "not_configured"
            ? "This part of SHONAX is temporarily unavailable. Please try again later."
            : report.message}{" "}
          No sample reports or fabricated totals are shown.
        </Notice>
      ) : data ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label="Gross collected"
              value={formatMinorCurrency(data.grossMinor, data.currency, format)}
              note="Verified successful payments in this period"
            />
            <Stat
              label="Platform commission"
              value={formatMinorCurrency(data.commissionMinor, data.currency, format)}
              note="Accrued or collected platform fees"
            />
            <Stat
              label="Refunded"
              value={formatMinorCurrency(data.refundedMinor, data.currency, format)}
              note="Succeeded refunds in this period"
            />
            <Stat
              label="Net to business"
              value={formatMinorCurrency(data.netMinor, data.currency, format)}
              note="Gross minus commission and refunds"
            />
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/55">
              Summary
            </p>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-4 border-b border-line pb-2">
                <dt className="text-ink/55">Successful payments</dt>
                <dd className="font-medium text-ink">{data.successfulCount}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-line pb-2">
                <dt className="text-ink/55">Currency</dt>
                <dd className="font-medium text-ink">{data.currency}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-line pb-2">
                <dt className="text-ink/55">From</dt>
                <dd className="font-medium text-ink">
                  {formatDashboardDate(data.from, format)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-line pb-2">
                <dt className="text-ink/55">To</dt>
                <dd className="font-medium text-ink">
                  {formatDashboardDate(data.to, format)}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-[11px] leading-5 text-ink/55">
              The CSV export contains successful transactions in this period with
              spreadsheet-safe escaping. Empty periods export a header row only.
            </p>
          </section>
        </>
      ) : null}
    </div>
  );
}
