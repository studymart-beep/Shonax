import type { Metadata } from "next";
import type { AdminAuditLog } from "@shonax/backend/contracts";
import { getAdminAuditLogs } from "@/lib/api/client";
import {
  formatDateTime,
  formatMetadata,
} from "@/lib/format";
import {
  PAGE_SIZE,
  pageOffset,
  readParam,
  readPositiveInt,
  type SearchParams,
} from "@/lib/pagination";
import { ROUTES } from "@/lib/routes";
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
import { ActivityIcon, SearchIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Activity logs",
  description: "Audit trail of merchant and administrator activity.",
};

export const instant = false;

const RESOURCE_TYPES = [
  "payment_link",
  "payment",
  "payout",
  "payout_account",
  "profile",
  "account_settings",
  "mfa",
  "refund",
  "dispute",
  "platform_settings",
];

const columns: DataTableColumn<AdminAuditLog>[] = [
  {
    key: "time",
    header: "Time",
    render: (event) => (
      <span className="whitespace-nowrap text-[11px] text-white/45">
        {formatDateTime(event.createdAt)}
      </span>
    ),
  },
  {
    key: "actor",
    header: "Actor",
    render: (event) => (
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-white/75">
          {event.actorName || event.actorEmail || "System"}
        </p>
        {event.actorEmail ? (
          <p className="mt-0.5 truncate text-[11px] text-white/40">
            {event.actorEmail}
          </p>
        ) : null}
      </div>
    ),
  },
  {
    key: "role",
    header: "Role",
    render: (event) => <StatusPill status={event.actorRole} />,
  },
  {
    key: "action",
    header: "Action",
    render: (event) => (
      <span className="font-mono text-[11px] text-white/70">{event.action}</span>
    ),
  },
  {
    key: "resource",
    header: "Resource",
    render: (event) => (
      <div className="min-w-0">
        <p className="text-xs text-white/60">{event.resourceType}</p>
        {event.resourceId ? (
          <p className="mt-0.5 truncate font-mono text-[10px] text-white/35">
            {event.resourceId}
          </p>
        ) : null}
      </div>
    ),
  },
  {
    key: "details",
    header: "Details",
    render: (event) => (
      <span className="block max-w-xs text-[11px] leading-5 text-white/45">
        {formatMetadata(event.metadata)}
      </span>
    ),
  },
];

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const page = readPositiveInt(params, "page");
  const search = readParam(params, "q");
  const resourceType = readParam(params, "resourceType");
  const actorRole = readParam(params, "actorRole");

  const result = await getAdminAuditLogs({
    limit: PAGE_SIZE,
    offset: pageOffset(page),
    search,
    resourceType,
    actorRole,
  });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Activity logs"
        title="Recorded platform activity."
        description="Audit events written by the backend as merchants and administrators act: link creation and deletion, bank account updates, profile changes, MFA and admin operations. Nothing here is reconstructed."
      />

      <FilterBar action={ROUTES.activity} resetHref={ROUTES.activity}>
        <FilterField label="Search action" className="sm:max-w-xs sm:flex-1">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              type="search"
              name="q"
              defaultValue={search}
              placeholder="e.g. payment_link"
              aria-label="Search audit actions"
              className={`${filterInputClass} pl-9`}
            />
          </div>
        </FilterField>
        <FilterField label="Resource" className="sm:w-48">
          <select
            name="resourceType"
            defaultValue={resourceType ?? ""}
            aria-label="Filter by resource type"
            className={filterInputClass}
          >
            <option value="">All resources</option>
            {RESOURCE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Actor" className="sm:w-44">
          <select
            name="actorRole"
            defaultValue={actorRole ?? ""}
            aria-label="Filter by actor role"
            className={filterInputClass}
          >
            <option value="">All actors</option>
            <option value="user">Merchants</option>
            <option value="admin">Administrators</option>
            <option value="system">System</option>
          </select>
        </FilterField>
      </FilterBar>

      <div className="rounded-2xl border border-white/10 bg-night-panel p-4 sm:p-5">
        {!result.ok ? (
          <Notice tone="dark" title="Activity unavailable">
            {result.message}
          </Notice>
        ) : (
          <>
            <DataTable
              rows={result.data}
              columns={columns}
              rowKey={(event) => event.id}
              empty={
                <EmptyState
                  title="No activity matches"
                  description="Adjust the action, resource or actor filters."
                  icon={<ActivityIcon className="h-5 w-5" />}
                />
              }
            />
            {result.pagination ? (
              <div className="mt-4">
                <Pagination
                  pagination={result.pagination}
                  basePath={ROUTES.activity}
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
