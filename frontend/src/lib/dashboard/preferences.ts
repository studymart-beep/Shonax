import { cache } from "react";
import type { AccountSettings } from "@shonax/backend/contracts";
import { getAccountSettings } from "@/lib/api/resources";
import {
  displayFormatFromSettings,
  type DisplayFormatOptions,
} from "./format";

export { displayFormatFromSettings };

/**
 * Request-scoped account settings lookup shared by the dashboard layout and
 * pages that need display preferences. React `cache` keeps it to a single API
 * call per request even when several server components ask for it.
 */
export const getDisplayPreferences = cache(
  async (): Promise<AccountSettings | null> => {
    const result = await getAccountSettings();
    return result.ok ? result.data : null;
  },
);

export const getDisplayFormat = cache(
  async (): Promise<DisplayFormatOptions> =>
    displayFormatFromSettings(await getDisplayPreferences()),
);
