import { io } from "next/cache";
import { requireVerifiedUser } from "@/lib/supabase/auth";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { getDisplayPreferences } from "@/lib/dashboard/preferences";
import { getNotificationSummary } from "@/lib/dashboard/notifications";
import { UserShell } from "@/components/shell/user-shell";
import { ThemeSync } from "@/components/theme/theme-sync";

/**
 * Authenticated workspace: render on demand so the server-side Supabase guard
 * validates the session on every request. Never prerendered as static content.
 */
export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await io();
  const user = await requireVerifiedUser();
  const [profile, preferences, notifications] = await Promise.all([
    getCurrentProfile(),
    getDisplayPreferences(),
    getNotificationSummary(),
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
      unreadNotifications={notifications?.unreadCount ?? 0}
    >
      <ThemeSync theme={preferences?.theme ?? "system"} />
      {children}
    </UserShell>
  );
}
