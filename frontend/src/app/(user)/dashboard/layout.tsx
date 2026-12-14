import { Suspense } from "react";
import { io } from "next/cache";
import { requireVerifiedUser } from "@/lib/supabase/auth";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { getDisplayPreferences } from "@/lib/dashboard/preferences";
import { getNotificationSummary } from "@/lib/dashboard/notifications";
import { NotificationBell, UserShell } from "@/components/shell/user-shell";
import { ThemeSync } from "@/components/theme/theme-sync";

/**
 * Authenticated workspace: render on demand so the server-side Supabase guard
 * validates the session on every request. Never prerendered as static content.
 */
export const instant = false;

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

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await io();
  const user = await requireVerifiedUser();
  const [profile, preferences] = await Promise.all([
    getCurrentProfile(),
    getDisplayPreferences(),
  ]);
  const name =
    profile?.full_name ||
    (typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : null) ||
    user.email?.split("@")[0] ||
    "SHONAX user";

  return (
    <UserShell
      user={{ name, email: user.email ?? profile?.email ?? "" }}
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
      <ThemeSync theme={preferences?.theme ?? "system"} />
      {children}
    </UserShell>
  );
}
