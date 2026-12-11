import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "./config";
import { getSupabaseServerClient } from "./server";
import { ROUTES } from "@/lib/routes";

/**
 * Resolve the verified Supabase user on the server.
 *
 * getUser() validates the access token with Supabase Auth rather than trusting
 * client-provided session data. Returns null when unauthenticated or when
 * Supabase is not configured yet.
 */
export const getVerifiedUser = cache(async (): Promise<User | null> => {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = await getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user;
  } catch {
    return null;
  }
});

export function isEmailVerified(user: User): boolean {
  return Boolean(user.email_confirmed_at || user.confirmed_at);
}

/**
 * Authoritative server-side guard for the user dashboard.
 * Unauthenticated users are sent to login; unverified users are sent to the
 * verification screen until they confirm their email.
 */
export async function requireVerifiedUser(): Promise<User> {
  if (!isSupabaseConfigured()) {
    redirect(`${ROUTES.login}?error=configuration`);
  }

  const user = await getVerifiedUser();

  if (!user) {
    redirect(`${ROUTES.login}?next=${encodeURIComponent(ROUTES.dashboard)}`);
  }

  if (!isEmailVerified(user)) {
    redirect(
      `${ROUTES.verifyEmail}?email=${encodeURIComponent(user.email ?? "")}`,
    );
  }

  return user;
}
