import { cache } from "react";
import { isSupabaseConfigured } from "./config";
import { getSupabaseServerClient } from "./server";
import { getVerifiedUser } from "./auth";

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
 */
export const getCurrentProfile = cache(async (): Promise<ShonaxProfile | null> => {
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
});
