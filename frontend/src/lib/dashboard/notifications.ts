import { cache } from "react";
import { listNotifications } from "@/lib/api/resources";

/**
 * Request-scoped unread summary shared by the dashboard shell and pages.
 * Uses the smallest possible page size because only the counters are needed.
 */
export const getNotificationSummary = cache(async () => {
  const result = await listNotifications({ limit: 1, offset: 0 });
  return result.ok ? result.data : null;
});
