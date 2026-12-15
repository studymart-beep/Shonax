import type { Metadata } from "next";
import Link from "next/link";
import {
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
  type AdminTransaction,
} from "@shonax/backend/contracts";
import { getAdminTransactions } from "@/lib/api/client";
import { formatDateTime, formatMoney } from "@/lib/format";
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
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/status-pill";
import { Pagination } from "@/components/ui/pagination";
import {
  FilterBar,
  FilterField,
  filterInputClass,
} from "@/components/ui/filter-bar";
import { LayersIcon, SearchIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Transactions",
  description: "All payment transactions across SHONAX merchants.",
};

export const instant = false;

const columns: DataTableColumn<AdminTransaction>[] = [
  {
    key: "merchant",
    header: "Merchant",
    render: (transaction) => (
      <div className="min-w-0">
        <Link
          href={merchantDetailRoute(transaction.ownerId)}
          className="truncate text-xs font-medium text-white/80 hover:text-accent"
        >
          {transaction.ownerName}
        </Link>
        <p className="mt-0.5 truncate text-[11px] text-white/40">
          {transaction.ownerEmail}
        </p>
      </div>
    ),
  },
  {
    key: "reference",
    header: "Reference",
    render: (transaction) => (
      <span className="whitespace-nowrap font-mono text-[11px] text-white/65">
        {transaction.reference}
      </span>
    ),
  },
  {
    key: "amount",
    header: "Amount",
    align: "right",
    render: (transaction) => (
      <span className="whitespace-nowrap text-xs text-white/75">
        {formatMoney(transaction.amountMinor, transaction.currency)}
      </span>
    ),
  },
  {
    key: "commission",
    header: "SHONAX 1%",
    align: "right",
    render: (transaction) =>
      transaction.commissionMinor === null ? (
        <span className="text-xs text-white/30">—</span>
      ) : (
        <span className="whitespace-nowrap text-xs text-accent">
          {formatMoney(transaction.commissionMinor, transaction.currency)}
        </span>
      ),
  },
  {
    key: "allocation",
    header: "Merchant allocation",
    align: "right",
    render: (transaction) =>
      transaction.merchantAmountMinor === null ||
      transaction.merchantAmountMinor === undefined ? (
        <span className="text-xs text-white/30">—</span>
      ) : (
        <span className="whitespace-nowrap text-xs text-emerald-300">
          {formatMoney(transaction.merchantAmountMinor, transaction.currency)}
        </span>
      ),
  },
  {
    key: "status",
    header: "Status",
    render: (transaction) => <StatusPill status={transaction.status} />,
  },
  {
    key: "created",
    header: "Date",
    render: (transaction) => (
      <span className="whitespace-nowrap text-[11px] text-white/45">
        {formatDateTime(transaction.createdAt)}
      </span>
    ),
  },
];

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const page = readPositiveInt(params, "page");
  const search = readParam(params, "q");
  const status = readParam(params, "status");
  const fromDate = readParam(params, "from");
  const toDate = readParam(params, "to");

  const result = await getAdminTransactions({
    limit: PAGE_SIZE,
    offset: pageOffset(page),
    search,
    status,
    from: fromDate ? `${fromDate}T00:00:00.000Z` : undefined,
    to: toDate ? `${toDate}T23:59:59.999Z` : undefined,
  });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Transactions"
        title="Platform payments."
        description="Every payment recorded by the backend, with the commission ledger split shown per payment. Unsuccessful payments never accrue commission."
      />

      <FilterBar action={ROUTES.transactions} resetHref={ROUTES.transactions}>
        <FilterField label="Search reference" className="sm:max-w-xs sm:flex-1">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              type="search"
              name="q"
              defaultValue={search}
              placeholder="Payment reference"
              aria-label="Search transactions"
              className={`${filterInputClass} pl-9`}
            />
          </div>
        </FilterField>
        <FilterField label="Status" className="sm:w-44">
          <select
            name="status"
            defaultValue={status ?? ""}
            aria-label="Filter by status"
            className={filterInputClass}
          >
            <option value="">All statuses</option>
            {PAYMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {PAYMENT_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="From" className="sm:w-40">
          <input
            type="date"
            name="from"
            defaultValue={fromDate}
            aria-label="From date"
            className={filterInputClass}
          />
        </FilterField>
        <FilterField label="To" className="sm:w-40">
          <input
            type="date"
            name="to"
            defaultValue={toDate}
            aria-label="To date"
            className={filterInputClass}
          />
        </FilterField>
      </FilterBar>

      <div className="rounded-2xl border border-white/10 bg-night-panel p-4 sm:p-5">
        {!result.ok ? (
          <Notice tone="dark" title="Transactions unavailable">
            {result.message}
          </Notice>
        ) : (
          <>
            <DataTable
              rows={result.data}
              columns={columns}
              rowKey={(transaction) => transaction.id}
              empty={
                <EmptyState
                  title="No transactions match"
                  description="Adjust the reference, status or date filters."
                  icon={<LayersIcon className="h-5 w-5" />}
                />
              }
            />
            {result.pagination ? (
              <div className="mt-4">
                <Pagination
                  pagination={result.pagination}
                  basePath={ROUTES.transactions}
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
