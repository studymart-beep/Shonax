"use server";

import { redirect } from "next/navigation";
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

  redirect(ROUTES.login);
}
