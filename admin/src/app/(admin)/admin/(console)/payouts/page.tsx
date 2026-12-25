import type { Metadata } from "next";
import Link from "next/link";
import type { AdminPayout } from "@shonax/backend/contracts";
import { AutoRefresh } from "@/components/shell/auto-refresh";
import { getAdminPayouts, getAdminPayoutSummary } from "@/lib/api/client";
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
import {
  FilterBar,
  FilterField,
  filterInputClass,
} from "@/components/ui/filter-bar";
import {
  AlertTriangleIcon,
  BanknoteIcon,
  CheckIcon,
  ClockIcon,
  RefreshIcon,
  SearchIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Payouts",
  description: "Merchant settlement and payout records.",
};

export const instant = false;

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  processing: "Processing",
  paid: "Successful",
  failed: "Failed",
  cancelled: "Cancelled",
};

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
    key: "bank",
    header: "Settlement account",
    render: (payout) => (
      <div className="min-w-0">
        <p className="truncate text-xs text-white/70">
          {payout.bankName ||
            (payout.destinationRecorded ? "No account" : "Not recorded")}
        </p>
        <p className="mt-0.5 truncate font-mono text-[11px] text-white/40">
          {payout.bankAccountNumber || "—"}
          {payout.accountName ? ` · ${payout.accountName}` : ""}
        </p>
      </div>
    ),
  },
  {
    key: "amount",
    header: "Payout",
    align: "right",
    render: (payout) => {
      const adjustments = payout.adjustmentsMinor ?? 0;
      return (
        <div className="whitespace-nowrap text-right">
          <p className="text-xs font-medium text-white">
            {formatMoney(payout.amountMinor + adjustments, payout.currency)}
          </p>
          {adjustments !== 0 ? (
            <p
              className={`mt-0.5 text-[11px] ${
                adjustments < 0 ? "text-rose-300" : "text-emerald-300"
              }`}
            >
              {adjustments > 0 ? "+" : ""}
              {formatMoney(adjustments, payout.currency)} adj.
            </p>
          ) : null}
        </div>
      );
    },
  },
  {
    key: "status",
    header: "Status",
    render: (payout) => (
      <StatusPill
        status={payout.status}
        label={STATUS_LABELS[payout.status] ?? payout.status}
      />
    ),
  },
  {
    key: "settled",
    header: "Settlement date",
    render: (payout) => (
      <div className="whitespace-nowrap text-[11px] text-white/45">
        <p>
          {payout.status === "paid" ? "Settled" : "Updated"}{" "}
          {formatDate(payout.updatedAt)}
        </p>
        <p className="mt-0.5">
          {payout.periodStart ? formatDate(payout.periodStart) : "—"} →{" "}
          {payout.periodEnd ? formatDate(payout.periodEnd) : "—"}
        </p>
      </div>
    ),
  },
  {
    key: "reference",
    header: "Reference",
    render: (payout) => (
      <div className="min-w-0 whitespace-nowrap font-mono text-[11px] text-white/60">
        <p>{payout.reference}</p>
        <p className="mt-0.5 truncate text-white/35">
          {payout.providerPayoutId || payout.provider || "Provider ref. not recorded"}
        </p>
      </div>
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

export default async function PayoutsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const page = readPositiveInt(params, "page");
  const status = readParam(params, "status");
  const search = readParam(params, "q");

  const [summary, payouts] = await Promise.all([
    getAdminPayoutSummary(),
    getAdminPayouts({
      limit: PAGE_SIZE,
      offset: pageOffset(page),
      status,
      search,
    }),
  ]);

  const totals = summary.ok ? summary.data.totals : null;
  const available = totals !== null;
  const totalFor = (target: string) =>
    totals?.find((row) => row.status === target);
  const amount = (target: string) => {
    const row = totalFor(target);
    return available ? formatMoney(row?.amountMinor ?? 0, summary.ok ? summary.data.currency : "NGN") : "Unavailable";
  };
  const count = (target: string) =>
    available ? formatCount(totalFor(target)?.count ?? 0) : "Unavailable";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AutoRefresh />
      <PageHeader
        eyebrow="Payouts"
        title="Merchant payouts."
        description="Settlement records from the payout ledger. A successful customer payment is never shown as a payout on its own."
      />

      {!summary.ok ? (
        <Notice tone="dark" title="Payout totals unavailable">
          {summary.message}
        </Notice>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Pending payouts"
          value={amount("pending")}
          note={`${count("pending")} awaiting processing.`}
          icon={ClockIcon}
          tone={available && (totalFor("pending")?.count ?? 0) > 0 ? "warning" : "neutral"}
        />
        <StatCard
          label="Processing payouts"
          value={amount("processing")}
          note={`${count("processing")} with the provider.`}
          icon={RefreshIcon}
          tone={available && (totalFor("processing")?.count ?? 0) > 0 ? "warning" : "neutral"}
        />
        <StatCard
          label="Successful payouts"
          value={amount("paid")}
          note={`${count("paid")} settled to merchants.`}
          icon={CheckIcon}
          tone="positive"
        />
        <StatCard
          label="Failed payouts"
          value={amount("failed")}
          note={`${count("failed")} needing attention.`}
          icon={AlertTriangleIcon}
          tone={available && (totalFor("failed")?.count ?? 0) > 0 ? "negative" : "neutral"}
        />
      </div>

      <FilterBar action={ROUTES.payouts} resetHref={ROUTES.payouts}>
        <FilterField label="Search" className="sm:max-w-xs sm:flex-1">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              type="search"
              name="q"
              defaultValue={search}
              placeholder="Merchant, email or reference"
              aria-label="Search payouts"
              className={`${filterInputClass} pl-9`}
            />
          </div>
        </FilterField>
        <FilterField label="Status" className="sm:w-52">
          <select
            name="status"
            defaultValue={status ?? ""}
            aria-label="Filter payouts by status"
            className={filterInputClass}
          >
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="paid">Successful</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </FilterField>
      </FilterBar>

      <div className="rounded-2xl border border-white/10 bg-night-panel p-4 sm:p-5">
        {!payouts.ok ? (
          <Notice tone="dark" title="Payouts unavailable">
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
                  title="No payout records match"
                  description={
                    status || search
                      ? "Try another merchant, reference or status."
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
                  basePath={ROUTES.payouts}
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
