import type { Metadata } from "next";
import type { AdminNotification } from "@shonax/backend/contracts";
import { getAdminNotifications } from "@/lib/api/client";
import { formatDateTime, formatMoney } from "@/lib/format";
import {
  PAGE_SIZE,
  pageOffset,
  readParam,
  readPositiveInt,
  type SearchParams,
} from "@/lib/pagination";
import { ROUTES } from "@/lib/routes";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/admin-notifications";
import { AutoRefresh } from "@/components/shell/auto-refresh";
import { Badge, Notice } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { BellIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Notifications",
  description: "Settlement and platform notifications for administrators.",
};

export const instant = false;

function metaText(
  metadata: Record<string, unknown>,
  key: string,
): string | null {
  const value = metadata[key];
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function NotificationCard({
  notification,
}: {
  notification: AdminNotification;
}) {
  const metadata = notification.metadata;
  const merchant = metaText(metadata, "merchantName") ?? "Merchant";
  const amountMinor = metadata.amountMinor;
  const currency = metaText(metadata, "currency");
  const amount =
    typeof amountMinor === "number" && currency
      ? formatMoney(amountMinor, currency)
      : currency
        ? `${currency} amount unavailable`
        : "Amount unavailable";
  const paymentReference = metaText(metadata, "paymentReference");
  const settlementReference = metaText(metadata, "settlementReference");
  const settlementDate = metaText(metadata, "settlementDate");

  const rows: [string, string | null][] = [
    ["Merchant", merchant],
    ["Settled amount", amount],
    ["Currency", currency],
    ["Payment reference", paymentReference],
    ["Settlement reference", settlementReference],
    ["Settlement date", settlementDate ? formatDateTime(settlementDate) : null],
  ];

  return (
    <li className="rounded-2xl border border-white/10 bg-night-panel p-4 sm:p-5">
      <div className="flex items-start gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
          <BellIcon className="h-5 w-5" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-white">
              {notification.title}
            </p>
            {notification.readAt ? (
              <Badge tone="dark">Read</Badge>
            ) : (
              <Badge tone="accent">Unread</Badge>
            )}
          </div>

          <p className="mt-1 text-xs leading-5 text-white/60">
            {notification.body}
          </p>

          <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-[11px] sm:grid-cols-2">
            {rows
              .filter(([, value]) => Boolean(value))
              .map(([label, value]) => (
                <div key={label} className="flex min-w-0 gap-1.5">
                  <dt className="shrink-0 text-white/40">{label}:</dt>
                  <dd className="min-w-0 break-words text-white/70">{value}</dd>
                </div>
              ))}
          </dl>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] text-white/35">
              {formatDateTime(notification.createdAt)}
            </span>
            {!notification.readAt ? (
              <form action={markNotificationReadAction}>
                <input type="hidden" name="id" value={notification.id} />
                <button
                  type="submit"
                  className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                >
                  Mark as read
                </button>
              </form>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const page = readPositiveInt(params, "page");
  const unreadOnly = readParam(params, "filter") === "unread";

  const result = await getAdminNotifications({
    limit: PAGE_SIZE,
    offset: pageOffset(page),
    unreadOnly,
  });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AutoRefresh />
      <PageHeader
        eyebrow="Notifications"
        title="Settlement notifications."
        description="Confirmed merchant settlements and platform events. Each entry comes from a verified provider settlement and is never replayed twice."
        actions={
          unreadOnly ? (
            <a
              href={ROUTES.notifications}
              className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              Show all
            </a>
          ) : (
            <a
              href={`${ROUTES.notifications}?filter=unread`}
              className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              Show unread
            </a>
          )
        }
      />

      {!result.ok ? (
        <Notice tone="dark" title="Notifications unavailable">
          {result.message}
        </Notice>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-white/55">
              {result.data.unreadCount} unread of {result.data.total}
            </p>
            {result.data.unreadCount > 0 ? (
              <form action={markAllNotificationsReadAction}>
                <button
                  type="submit"
                  className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                >
                  Mark all as read
                </button>
              </form>
            ) : null}
          </div>

          {result.data.items.length === 0 ? (
            <EmptyState
              title={unreadOnly ? "No unread notifications" : "No notifications yet"}
              description="Confirmed settlements and platform events will appear here."
              icon={<BellIcon className="h-5 w-5" />}
            />
          ) : (
            <ul className="space-y-3">
              {result.data.items.map((notification) => (
                <NotificationCard
                  key={notification.id}
                  notification={notification}
                />
              ))}
            </ul>
          )}

          {result.pagination ? (
            <Pagination
              pagination={result.pagination}
              basePath={ROUTES.notifications}
              params={params}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
