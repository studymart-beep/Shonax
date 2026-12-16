import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { isSupabaseConfigured } from "./config";
import { getSupabaseServerClient } from "./server";
import { getVerifiedUser } from "./auth";
import { CACHE_TAGS } from "@/lib/cache-tags";

export type AccountType = "individual" | "business";

export type ShonaxProfile = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  account_type: AccountType;
  business_name: string | null;
  terms_accepted_at: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * Load the signed-in user's own profile.
 *
 * RLS on public.profiles restricts this query to the authenticated user's row.
 * The browser-scoped private cache lets a prefetched dashboard route reuse the
 * row; profile edits expire it through the `profile` tag.
 */
async function loadCurrentProfile(): Promise<ShonaxProfile | null> {
  "use cache: private";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag(CACHE_TAGS.profile);

  if (!isSupabaseConfigured()) return null;

  const user = await getVerifiedUser();
  if (!user) return null;

  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, phone, account_type, business_name, terms_accepted_at, created_at, updated_at",
    )
    .eq("id", user.id)
    .maybeSingle<ShonaxProfile>();

  if (error) return null;
  return data;
}

/**
 * Request-deduped profile lookup: the dashboard layout and page (plus any
 * other caller in the same navigation) share one Supabase query.
 */
export const getCurrentProfile = cache(loadCurrentProfile);
