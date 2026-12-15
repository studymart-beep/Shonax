import type { Metadata } from "next";
import Link from "next/link";
import type { AdminMerchant } from "@shonax/backend/contracts";
import { getAdminMerchants } from "@/lib/api/client";
import { formatCount, formatDate } from "@/lib/format";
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
import { CollectionTotals } from "@/components/ui/collection-totals";
import { StatusPill } from "@/components/ui/status-pill";
import { Pagination } from "@/components/ui/pagination";
import { FilterBar, FilterField, filterInputClass } from "@/components/ui/filter-bar";
import { SearchIcon, UsersIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Merchants",
  description: "Registered SHONAX merchants and their platform totals.",
};

export const instant = false;

const columns: DataTableColumn<AdminMerchant>[] = [
  {
    key: "merchant",
    header: "Merchant",
    render: (merchant) => (
      <div className="min-w-0">
        <Link
          href={merchantDetailRoute(merchant.id)}
          className="font-medium text-white hover:text-accent"
        >
          {merchant.businessName || merchant.fullName || "Unnamed merchant"}
        </Link>
        <p className="mt-0.5 truncate text-[11px] text-white/40">
          {merchant.fullName} · {merchant.accountType}
        </p>
      </div>
    ),
  },
  {
    key: "email",
    header: "Email",
    render: (merchant) => (
      <span className="text-xs text-white/65">{merchant.email || "—"}</span>
    ),
  },
  {
    key: "created",
    header: "Registered",
    render: (merchant) => (
      <span className="whitespace-nowrap text-xs text-white/55">
        {formatDate(merchant.createdAt)}
      </span>
    ),
  },
  {
    key: "role",
    header: "Account",
    render: (merchant) => <StatusPill status={merchant.role} />,
  },
  {
    key: "links",
    header: "Links",
    align: "right",
    render: (merchant) =>
      merchant.totals ? formatCount(merchant.totals.linksCount) : "—",
  },
  {
    key: "payments",
    header: "Successful",
    align: "right",
    render: (merchant) =>
      merchant.totals ? formatCount(merchant.totals.successfulPayments) : "—",
  },
  {
    key: "collected",
    header: "Collected",
    align: "right",
    render: (merchant) => (
      <CollectionTotals collections={merchant.totals?.collections} />
    ),
  },
  {
    key: "action",
    header: "",
    align: "right",
    render: (merchant) => (
      <Link
        href={merchantDetailRoute(merchant.id)}
        className="inline-flex h-8 items-center rounded-full border border-white/10 px-3 text-xs font-medium text-white/70 transition-colors hover:bg-white/5 hover:text-white"
      >
        View
      </Link>
    ),
  },
];

export default async function MerchantsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const page = readPositiveInt(params, "page");
  const search = readParam(params, "q");

  const result = await getAdminMerchants({
    limit: PAGE_SIZE,
    offset: pageOffset(page),
    search,
  });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Merchants"
        title="Registered merchants."
        description="Every SHONAX account, with link counts, collected payments and per-currency totals resolved by the backend."
      />

      <FilterBar action={ROUTES.merchants} resetHref={ROUTES.merchants}>
        <FilterField label="Search" className="sm:max-w-xs sm:flex-1">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              type="search"
              name="q"
              defaultValue={search}
              placeholder="Name, business or email"
              aria-label="Search merchants"
              className={`${filterInputClass} pl-9`}
            />
          </div>
        </FilterField>
      </FilterBar>

      <div className="rounded-2xl border border-white/10 bg-night-panel p-4 sm:p-5">
        {!result.ok ? (
          <Notice tone="dark" title="Merchants unavailable">
            {result.message}
          </Notice>
        ) : (
          <>
            <DataTable
              rows={result.data}
              columns={columns}
              rowKey={(merchant) => merchant.id}
              empty={
                <EmptyState
                  title={search ? "No merchants match that search" : "No merchants yet"}
                  description={
                    search
                      ? "Try a different name, business name or email address."
                      : "Accounts appear here after they register on SHONAX."
                  }
                  icon={<UsersIcon className="h-5 w-5" />}
                />
              }
            />
            {result.pagination ? (
              <div className="mt-4">
                <Pagination
                  pagination={result.pagination}
                  basePath={ROUTES.merchants}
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
