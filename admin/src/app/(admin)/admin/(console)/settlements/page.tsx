import type { Metadata } from "next";
import Link from "next/link";
import type { AdminPayout } from "@shonax/backend/contracts";
import { getAdminFinanceSummary, getAdminPayouts } from "@/lib/api/client";
import { formatCount, formatDate, formatMoney } from "@/lib/format";
import {
  PAGE_SIZE,
  pageOffset,
  readParam,
  readPositiveInt,
  type SearchParams,
} from "@/lib/pagination";
import { merchantDetailRoute, ROUTES } from "@/lib/routes";
import { Notice } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/status-pill";
import { Pagination } from "@/components/ui/pagination";
import { FilterBar, FilterField, filterInputClass } from "@/components/ui/filter-bar";
import { BanknoteIcon, ClockIcon, WalletIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Settlements",
  description: "Merchant settlement and payout records.",
};

export const instant = false;

const columns: DataTableColumn<AdminPayout>[] = [
  {
    key: "merchant",
    header: "Merchant",
    render: (payout) => (
      <div className="min-w-0">
        <Link
          href={merchantDetailRoute(payout.ownerId)}
          className="truncate text-xs font-medium text-white/80 hover:text-accent"
        >
          {payout.ownerName}
        </Link>
        <p className="mt-0.5 truncate text-[11px] text-white/40">
          {payout.ownerEmail}
        </p>
      </div>
    ),
  },
  {
    key: "reference",
    header: "Reference",
    render: (payout) => (
      <span className="whitespace-nowrap font-mono text-[11px] text-white/60">
        {payout.reference}
      </span>
    ),
  },
  {
    key: "amount",
    header: "Settled",
    align: "right",
    render: (payout) => (
      <span className="whitespace-nowrap text-xs text-white/75">
        {formatMoney(payout.amountMinor, payout.currency)}
      </span>
    ),
  },
  {
    key: "adjustments",
    header: "Adjustments",
    align: "right",
    render: (payout) => {
      const adjustments = payout.adjustmentsMinor ?? 0;
      if (adjustments === 0) return <span className="text-xs text-white/30">—</span>;
      return (
        <span
          className={`whitespace-nowrap text-xs ${
            adjustments < 0 ? "text-rose-300" : "text-emerald-300"
          }`}
        >
          {adjustments > 0 ? "+" : ""}
          {formatMoney(adjustments, payout.currency)}
        </span>
      );
    },
  },
  {
    key: "effective",
    header: "Effective",
    align: "right",
    render: (payout) => (
      <span className="whitespace-nowrap text-xs font-medium text-white">
        {formatMoney(payout.amountMinor + (payout.adjustmentsMinor ?? 0), payout.currency)}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (payout) => <StatusPill status={payout.status} />,
  },
  {
    key: "period",
    header: "Period",
    render: (payout) => (
      <span className="whitespace-nowrap text-[11px] text-white/45">
        {payout.periodStart ? formatDate(payout.periodStart) : "—"} →{" "}
        {payout.periodEnd ? formatDate(payout.periodEnd) : "—"}
      </span>
    ),
  },
  {
    key: "created",
    header: "Created",
    render: (payout) => (
      <span className="whitespace-nowrap text-[11px] text-white/45">
        {formatDate(payout.createdAt)}
      </span>
    ),
  },
];

export default async function SettlementsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const page = readPositiveInt(params, "page");
  const status = readParam(params, "status");

  const [summary, payouts] = await Promise.all([
    getAdminFinanceSummary(),
    getAdminPayouts({
      limit: PAGE_SIZE,
      offset: pageOffset(page),
      status,
    }),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Settlements"
        title="Merchant settlements."
        description="Payout records stored by the backend. Adjustments are applied to the effective balance; the stored payout amount is never rewritten."
      />

      {!summary.ok ? (
        <Notice tone="dark" title="Settlement totals unavailable">
          {summary.message}
        </Notice>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Pending settlements"
            value={formatMoney(summary.data.settlementsPendingMinor, summary.data.currency)}
            note={`${formatCount(summary.data.settlementsPendingCount)} pending or processing.`}
            icon={ClockIcon}
            tone={summary.data.settlementsPendingCount > 0 ? "warning" : "neutral"}
          />
          <StatCard
            label="Completed settlements"
            value={formatMoney(summary.data.settlementsPaidMinor, summary.data.currency)}
            note={`${formatCount(summary.data.settlementsPaidCount)} marked paid.`}
            icon={BanknoteIcon}
            tone="positive"
          />
          <StatCard
            label="Merchant net collected"
            value={formatMoney(summary.data.merchantNetMinor, summary.data.currency)}
            note="After succeeded refunds."
            icon={WalletIcon}
          />
          <StatCard
            label="Commission accrued"
            value={formatMoney(summary.data.commissionAccruedMinor, summary.data.currency)}
            note="SHONAX share of collected payments."
            icon={BanknoteIcon}
            tone="accent"
          />
        </div>
      )}

      <FilterBar action={ROUTES.settlements} resetHref={ROUTES.settlements}>
        <FilterField label="Status" className="sm:w-52">
          <select
            name="status"
            defaultValue={status ?? ""}
            aria-label="Filter settlements by status"
            className={filterInputClass}
          >
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="paid">Paid</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </FilterField>
      </FilterBar>

      <div className="rounded-2xl border border-white/10 bg-night-panel p-4 sm:p-5">
        {!payouts.ok ? (
          <Notice tone="dark" title="Settlements unavailable">
            {payouts.message}
          </Notice>
        ) : (
          <>
            <DataTable
              rows={payouts.data}
              columns={columns}
              rowKey={(payout) => payout.id}
              empty={
                <EmptyState
                  title="No settlement records"
                  description={
                    status
                      ? "No payouts match that status."
                      : "Payout records appear here after settlements are created."
                  }
                  icon={<BanknoteIcon className="h-5 w-5" />}
                />
              }
            />
            {payouts.pagination ? (
              <div className="mt-4">
                <Pagination
                  pagination={payouts.pagination}
                  basePath={ROUTES.settlements}
                  params={params}
                />
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
