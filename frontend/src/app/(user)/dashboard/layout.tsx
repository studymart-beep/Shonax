import { Suspense } from "react";
import type { Metadata } from "next";
import { requireVerifiedUser } from "@/lib/supabase/auth";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { getDisplayPreferences } from "@/lib/dashboard/preferences";
import { getNotificationSummary } from "@/lib/dashboard/notifications";
import {
  NotificationBell,
  UserShell,
  type ShellUser,
} from "@/components/shell/user-shell";
import { ThemeSync } from "@/components/theme/theme-sync";

/**
 * Authenticated workspace shell.
 *
 * The layout itself renders synchronously: identity, theme preference and the
 * notification counter stream into their own Suspense boundaries. A top-level
 * await here would hold `{children}` (and the route's loading UI) behind the
 * session lookup on every navigation. Each page still calls
 * `requireVerifiedUser()` before rendering protected data, and the shared
 * private cache deduplicates the check across the layout and page.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

async function loadShellUser(): Promise<ShellUser> {
  const user = await requireVerifiedUser();
  const profile = await getCurrentProfile();
  const name =
    profile?.full_name ||
    (typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : null) ||
    user.email?.split("@")[0] ||
    "SHONAX user";

  return { name, email: user.email ?? profile?.email ?? "" };
}

/** Streamed into the header: a notification lookup must not delay navigation. */
async function NotificationBellLoader({ tone }: { tone: "light" | "dark" }) {
  const notifications = await getNotificationSummary();
  return (
    <NotificationBell
      unreadCount={notifications?.unreadCount ?? 0}
      tone={tone}
    />
  );
}

function NotificationBellFallback() {
  return <span aria-hidden="true" className="h-9 w-9 shrink-0" />;
}

async function ThemeLoader() {
  const preferences = await getDisplayPreferences();
  return <ThemeSync theme={preferences?.theme ?? "light"} />;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const userPromise = loadShellUser();

  return (
    <UserShell
      user={userPromise}
      mobileNotification={
        <Suspense fallback={<NotificationBellFallback />}>
          <NotificationBellLoader tone="dark" />
        </Suspense>
      }
      desktopNotification={
        <Suspense fallback={<NotificationBellFallback />}>
          <NotificationBellLoader tone="light" />
        </Suspense>
      }
    >
      <Suspense fallback={null}>
        <ThemeLoader />
      </Suspense>
      {children}
    </UserShell>
  );
}
