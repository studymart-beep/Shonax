import { cacheLife, cacheTag } from "next/cache";
import { listNotifications } from "@/lib/api/resources";
import { CACHE_TAGS } from "@/lib/cache-tags";

/**
 * Unread summary shared by the dashboard shell and pages.
 * Uses the smallest possible page size because only the counters are needed.
 * The private cache keeps the header bell from re-querying on every navigation;
 * reading a notification expires it through the `notifications` tag.
 */
export async function getNotificationSummary() {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  cacheTag(CACHE_TAGS.notifications);

  const result = await listNotifications({ limit: 1, offset: 0 });
  return result.ok ? result.data : null;
}
