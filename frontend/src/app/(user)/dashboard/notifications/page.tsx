import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { Badge } from "@/components/ui/feedback";
import { Notice } from "@/components/ui/feedback";
import { listNotifications } from "@/lib/api/resources";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import { requireVerifiedUser } from "@/lib/supabase/auth";
import { NotificationCenter } from "./notification-center";

export const metadata: Metadata = {
  title: "Notifications",
  description: "Payment, payout, security and account notifications for your workspace.",
  robots: { index: false, follow: false },
};

export const instant = false;

export default async function NotificationsPage() {
  await requireVerifiedUser();

  const [format, result] = await Promise.all([
    getDisplayFormat(),
    listNotifications({ limit: 50, offset: 0 }),
  ]);

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Notifications"
        description="Verified events from your payments, payout account and security activity."
        breadcrumbs={[{ label: "Notifications" }]}
        badge={
          result.ok && result.data.unreadCount > 0 ? (
            <Badge tone="accent">{result.data.unreadCount} unread</Badge>
          ) : (
            <Badge tone="neutral">All caught up</Badge>
          )
        }
      />

      {result.ok ? (
        <NotificationCenter
          notifications={result.data.items}
          total={result.data.total}
          format={format}
        />
      ) : (
        <Notice tone="warning" title="Notifications unavailable">
          <p>
            {result.reason === "not_configured"
              ? "The SHONAX API is not configured for this deployment, so notifications cannot be loaded."
              : result.message}
          </p>
        </Notice>
      )}
    </div>
  );
}
