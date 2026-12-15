import type { Metadata } from "next";
import type { AdminPaymentLink } from "@shonax/backend/contracts";
import { getAdminAuditLogs, getAdminPaymentLinks } from "@/lib/api/client";
import { formatCount, formatDate, formatDateTime, formatMoney } from "@/lib/format";
import {
  PAGE_SIZE,
  pageOffset,
  readParam,
  readPositiveInt,
  type SearchParams,
} from "@/lib/pagination";
import { merchantDetailRoute, ROUTES } from "@/lib/routes";
import Link from "next/link";
import { Notice } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { CollectionTotals } from "@/components/ui/collection-totals";
import { StatusPill } from "@/components/ui/status-pill";
import { Pagination } from "@/components/ui/pagination";
import {
  FilterBar,
  FilterField,
  filterInputClass,
} from "@/components/ui/filter-bar";
import { SectionCard } from "@/components/ui/section-card";
import {
  CreditCardIcon,
  SearchIcon,
  TrashIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Payment links",
  description: "Payment links created across SHONAX merchants.",
};

export const instant = false;

function metaString(
  metadata: Record<string, unknown>,
  key: string,
): string | null {
  const value = metadata[key];
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : null;
}

const columns: DataTableColumn<AdminPaymentLink>[] = [
  {
    key: "link",
    header: "Link",
    render: (link) => (
      <div className="min-w-0">
        <p className="truncate font-medium text-white">{link.title}</p>
        <p className="mt-0.5 truncate font-mono text-[11px] text-white/40">
          {link.slug ? `/p/${link.slug}` : `/pay/${link.code}`}
        </p>
      </div>
    ),
  },
  {
    key: "owner",
    header: "Merchant",
    render: (link) => (
      <div className="min-w-0">
        <Link
          href={merchantDetailRoute(link.ownerId)}
          className="truncate text-xs font-medium text-white/75 hover:text-accent"
        >
          {link.ownerName}
        </Link>
        <p className="mt-0.5 truncate text-[11px] text-white/40">
          {link.ownerEmail}
        </p>
      </div>
    ),
  },
  {
    key: "amount",
    header: "Link amount",
    align: "right",
    render: (link) => (
      <span className="whitespace-nowrap text-xs text-white/70">
        {formatMoney(link.amountMinor, link.currency)}
      </span>
    ),
  },
  {
    key: "collected",
    header: "Collected",
    align: "right",
    render: (link) => <CollectionTotals collections={link.stats?.collections} />,
  },
  {
    key: "payments",
    header: "Successful",
    align: "right",
    render: (link) =>
      link.stats ? formatCount(link.stats.successfulPayments) : "—",
  },
  {
    key: "created",
    header: "Created",
    render: (link) => (
      <span className="whitespace-nowrap text-xs text-white/55">
        {formatDate(link.createdAt)}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (link) => <StatusPill status={link.status} />,
  },
];

export default async function PaymentLinksPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const page = readPositiveInt(params, "page");
  const search = readParam(params, "q");
  const status = readParam(params, "status");

  const [links, deletions] = await Promise.all([
    getAdminPaymentLinks({
      limit: PAGE_SIZE,
      offset: pageOffset(page),
      search,
      status,
    }),
    getAdminAuditLogs({ action: "payment_link.deleted", limit: 8 }),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Payment links"
        title="Every link, every merchant."
        description="Cross-merchant payment link inventory with collected totals from verified payments."
      />

      <FilterBar action={ROUTES.paymentLinks} resetHref={ROUTES.paymentLinks}>
        <FilterField label="Search" className="sm:max-w-xs sm:flex-1">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              type="search"
              name="q"
              defaultValue={search}
              placeholder="Title, code or slug"
              aria-label="Search payment links"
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
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
            <option value="expired">Expired</option>
          </select>
        </FilterField>
      </FilterBar>

      <div className="rounded-2xl border border-white/10 bg-night-panel p-4 sm:p-5">
        {!links.ok ? (
          <Notice tone="dark" title="Payment links unavailable">
            {links.message}
          </Notice>
        ) : (
          <>
            <DataTable
              rows={links.data}
              columns={columns}
              rowKey={(link) => link.id}
              empty={
                <EmptyState
                  title={search || status ? "No links match those filters" : "No payment links yet"}
                  description={
                    search || status
                      ? "Try clearing the search or status filter."
                      : "Links appear here as merchants create them."
                  }
                  icon={<CreditCardIcon className="h-5 w-5" />}
                />
              }
            />
            {links.pagination ? (
              <div className="mt-4">
                <Pagination
                  pagination={links.pagination}
                  basePath={ROUTES.paymentLinks}
                  params={params}
                />
              </div>
            ) : null}
          </>
        )}
      </div>

      <SectionCard
        title="Deletion events"
        description="Deleted links are removed from the live table. These events come from the audit log, not from reconstructed history."
        actions={<TrashIcon className="h-4 w-4 text-white/45" />}
      >
        {!deletions.ok ? (
          <Notice tone="dark" title="Deletion events unavailable">
            {deletions.message}
          </Notice>
        ) : deletions.data.length === 0 ? (
          <EmptyState
            title="No deletion events recorded"
            description="Nothing has been deleted, or the audit log predates deletion tracking."
          />
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {deletions.data.map((event) => {
              const title = metaString(event.metadata, "title");
              const code = metaString(event.metadata, "code");
              const amount =
                metaString(event.metadata, "amountMinor") &&
                metaString(event.metadata, "currency")
                  ? formatMoney(
                      Number(metaString(event.metadata, "amountMinor")),
                      metaString(event.metadata, "currency") ?? "USD",
                    )
                  : null;

              return (
                <li
                  key={event.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white/85">
                      {title || "Deleted payment link"}
                      {code ? (
                        <span className="ml-2 font-mono text-[11px] text-white/40">
                          {code}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-white/40">
                      {event.actorName || event.actorEmail || event.actorRole}
                      {amount ? ` · ${amount}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-white/40">
                    {formatDateTime(event.createdAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
