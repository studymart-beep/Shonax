import Link from "next/link";
import { getAdminNotificationUnreadCount } from "@/lib/api/client";
import { ROUTES } from "@/lib/routes";
import { BellIcon } from "@/components/ui/icons";

/**
 * Global admin notification entry point. A failed count never hides the bell:
 * the notifications page still explains its own error state.
 */
export async function AdminNotificationBell() {
  const result = await getAdminNotificationUnreadCount();
  const unread = result.ok ? result.data.unreadCount : 0;
  const label =
    unread > 0
      ? `Notifications, ${unread} unread`
      : "Notifications, none unread";

  return (
    <Link
      href={ROUTES.notifications}
      aria-label={label}
      className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
    >
      <BellIcon className="h-[18px] w-[18px]" />
      {unread > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold leading-none text-white"
        >
          {unread > 9 ? "9+" : unread}
        </span>
      ) : null}
    </Link>
  );
}

export function AdminNotificationBellFallback() {
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/40"
    >
      <BellIcon className="h-[18px] w-[18px]" />
    </span>
  );
}
