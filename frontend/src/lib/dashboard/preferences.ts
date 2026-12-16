import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import type { AccountSettings } from "@shonax/backend/contracts";
import type { ApiResult } from "@/lib/api/client";
import { getAccountSettings } from "@/lib/api/resources";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  displayFormatFromSettings,
  type DisplayFormatOptions,
} from "./format";

export { displayFormatFromSettings };

/**
 * Request and navigation scoped account settings lookup.
 *
 * The dashboard layout, every page that formats money, the settings page and
 * the create-link form all need the same row. The browser-scoped private cache
 * shares one API call between them (and with a prefetched route), while the
 * `account-settings` tag expires it as soon as saved preferences change.
 * React `cache` additionally dedupes the call within one server request, so
 * the layout and the page never fetch the same settings twice.
 */
async function loadAccountSettings(): Promise<ApiResult<AccountSettings>> {
  "use cache: private";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag(CACHE_TAGS.accountSettings);
  return getAccountSettings();
}

export const getAccountSettingsCached = cache(loadAccountSettings);

export async function getDisplayPreferences(): Promise<AccountSettings | null> {
  const result = await getAccountSettingsCached();
  return result.ok ? result.data : null;
}

export async function getDisplayFormat(): Promise<DisplayFormatOptions> {
  return displayFormatFromSettings(await getDisplayPreferences());
}
