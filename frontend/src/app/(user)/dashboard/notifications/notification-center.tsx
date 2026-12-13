"use client";

import { useState, useTransition } from "react";
import type { NotificationCategory, NotificationRecord } from "@shonax/backend/contracts";
import { useRouter } from "next/navigation";
import {
  loadMoreNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/notifications";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import {
  AlertTriangleIcon,
  BellIcon,
  CheckIcon,
  ClockIcon,
  LinkIcon,
  ShieldCheckIcon,
  UserRoundIcon,
  WalletIcon,
} from "@/components/ui/icons";
import {
  formatDashboardDateTime,
  formatRelativeDate,
  type DisplayFormatOptions,
} from "@/lib/dashboard/format";

const categoryMeta: Record<
  NotificationCategory,
  {
    label: string;
    icon: typeof BellIcon;
    iconClass: string;
  }
> = {
  payment_successful: {
    label: "Successful payment",
    icon: CheckIcon,
    iconClass: "bg-brand-soft text-brand-text",
  },
  payment_failed: {
    label: "Failed payment",
    icon: AlertTriangleIcon,
    iconClass: "bg-accent-soft text-accent-strong",
  },
  payment_pending: {
    label: "Pending payment",
    icon: ClockIcon,
    iconClass: "bg-accent-soft text-accent-strong",
  },
  payment_link_activity: {
    label: "Payment link",
    icon: LinkIcon,
    iconClass: "bg-brand-soft text-brand-text",
  },
  security_alert: {
    label: "Security",
    icon: ShieldCheckIcon,
    iconClass: "bg-brand-soft text-brand-text",
  },
  account_update: {
    label: "Account",
    icon: UserRoundIcon,
    iconClass: "bg-brand-soft text-brand-text",
  },
  payout_account: {
    label: "Payout account",
    icon: WalletIcon,
    iconClass: "bg-brand-soft text-brand-text",
  },
};

const PAGE_SIZE = 50;

export function NotificationCenter({
  notifications,
  total,
  format,
}: {
  notifications: NotificationRecord[];
  total: number;
  format?: DisplayFormatOptions;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [localRead, setLocalRead] = useState<Record<string, boolean>>({});
  const [extra, setExtra] = useState<NotificationRecord[]>([]);
  const [extraTotal, setExtraTotal] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const effectiveTotal = extraTotal ?? total;
  const allNotifications = [
    ...notifications,
    ...extra.filter(
      (extraNotification) =>
        !notifications.some((notification) => notification.id === extraNotification.id),
    ),
  ];
  const hasMore = allNotifications.length < effectiveTotal;

  const unread = allNotifications.filter(
    (notification) => !notification.readAt && !localRead[notification.id],
  ).length;

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    setError(null);
    setLoadingMore(true);
    const result = await loadMoreNotificationsAction(allNotifications.length, PAGE_SIZE);
    setLoadingMore(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setExtraTotal(result.total);
    setExtra((previous) => {
      const seen = new Set([
        ...notifications.map((notification) => notification.id),
        ...previous.map((notification) => notification.id),
      ]);
      return [
        ...previous,
        ...result.items.filter((notification) => !seen.has(notification.id)),
      ];
    });
  }

  function markOne(id: string) {
    setError(null);
    setMarkingId(id);
    startTransition(async () => {
      const result = await markNotificationReadAction(id);
      setMarkingId(null);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setLocalRead((previous) => ({ ...previous, [id]: true }));
      router.refresh();
    });
  }

  function markAll() {
    setError(null);
    startTransition(async () => {
      const result = await markAllNotificationsReadAction();
      if (!result.ok) {
        setError(result.message);
        return;
      }
      const next: Record<string, boolean> = {};
      for (const notification of allNotifications) next[notification.id] = true;
      setLocalRead(next);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {error ? (
        <div aria-live="polite">
          <Notice tone="warning" title="Could not update notifications">
            <p>{error}</p>
          </Notice>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3">
        <div className="text-sm text-ink/70">
          <strong className="text-ink">{unread}</strong> unread
          {effectiveTotal > allNotifications.length
            ? ` · showing ${allNotifications.length} of ${effectiveTotal}`
            : null}
        </div>
        <button
          type="button"
          onClick={markAll}
          disabled={pending || unread === 0}
          className={buttonClasses("secondary", "sm")}
        >
          {pending ? "Updating…" : "Mark all as read"}
        </button>
      </div>

      {allNotifications.length === 0 ? (
        <div className="rounded-2xl border border-line bg-white p-10 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand-text">
            <BellIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-sm font-semibold text-ink">
            No notifications yet
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-ink/60">
            Verified payment, payout, security and account events will appear
            here. Marketing messages are never sent through this channel.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {allNotifications.map((notification) => {
            const meta = categoryMeta[notification.category];
            const Icon = meta.icon;
            const isRead =
              Boolean(notification.readAt) || Boolean(localRead[notification.id]);

            return (
              <li
                key={notification.id}
                className={`rounded-2xl border bg-white p-4 transition-colors ${
                  isRead ? "border-line" : "border-brand/20"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.iconClass}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-ivory px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink/55">
                        {meta.label}
                      </span>
                      {!isRead ? (
                        <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-on-brand">
                          New
                        </span>
                      ) : null}
                      <time
                        dateTime={notification.createdAt}
                        title={formatDashboardDateTime(notification.createdAt, format)}
                        className="ml-auto text-[11px] text-ink/50"
                      >
                        {formatRelativeDate(notification.createdAt, new Date(), format)}
                      </time>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-ink">
                      {notification.title}
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-ink/65">
                      {notification.body}
                    </p>
                    {!isRead ? (
                      <button
                        type="button"
                        onClick={() => markOne(notification.id)}
                        disabled={pending}
                        className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-text hover:text-brand-text-strong disabled:opacity-50"
                      >
                        {markingId === notification.id
                          ? "Marking…"
                          : "Mark as read"}
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && allNotifications.length > 0 ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore || pending}
            className={buttonClasses("secondary", "md")}
          >
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
