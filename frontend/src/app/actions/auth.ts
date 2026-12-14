"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { ROUTES } from "@/lib/routes";

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await getSupabaseServerClient();
      await supabase.auth.signOut();
    } catch {
      // Always send the user back to a signed-out screen.
    }
  }

  updateTag(CACHE_TAGS.session);
  redirect(ROUTES.login);
}

/**
 * Revoke every active session for this account, including the current one.
 * Used only from the authenticated Security settings section.
 */
export async function logoutEverywhereAction() {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await getSupabaseServerClient();
      await supabase.auth.signOut({ scope: "global" });
    } catch {
      // The redirect still returns the user to a signed-out screen.
    }
  }

  updateTag(CACHE_TAGS.session);
  redirect(ROUTES.login);
}
