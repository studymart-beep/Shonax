import { cache } from "react";
import { redirect } from "next/navigation";
import { cacheLife, cacheTag } from "next/cache";
import type { User } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "./config";
import { getSupabaseServerClient } from "./server";
import { CACHE_TAGS } from "@/lib/cache-tags";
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

/**
 * Verified user for dashboard rendering.
 *
 * The check itself still calls `getUser()`; only its result is kept briefly
 * in the browser-scoped private cache so a prefetched route can carry the
 * verified identity and React can deduplicate it across the layout and page.
 * A short lifetime keeps revocation responsive, and sign-out clears the
 * `session` tag.
 */
export async function getCachedVerifiedUser(): Promise<User | null> {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  cacheTag(CACHE_TAGS.session);
  return getVerifiedUser();
}

export function isEmailVerified(user: User): boolean {
  return Boolean(user.email_confirmed_at || user.confirmed_at);
}

export type MfaAssurance = {
  currentLevel: string | null;
  nextLevel: string | null;
  /** An aal1 session for an account with a verified factor still needs aal2. */
  requiresMfa: boolean;
};

/**
 * Read the assurance level carried by the current session. Supabase computes
 * the next level from the account's verified factors, so deleting a factor
 * (for example after recovery-code use) automatically clears the requirement.
 */
export const getMfaAssurance = cache(async (): Promise<MfaAssurance | null> => {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = await getSupabaseServerClient();
    const { data, error } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

    if (error || !data) return null;

    return {
      currentLevel: data.currentLevel ?? null,
      nextLevel: data.nextLevel ?? null,
      requiresMfa: data.currentLevel === "aal1" && data.nextLevel === "aal2",
    };
  } catch {
    return null;
  }
});

/**
 * Authoritative server-side guard for the user dashboard.
 * Unauthenticated users are sent to login; unverified users are sent to the
 * verification screen until they confirm their email. Accounts with a verified
 * authenticator factor must complete the second factor before any dashboard
 * data is rendered.
 */
export async function requireVerifiedUser(): Promise<User> {
  if (!isSupabaseConfigured()) {
    redirect(`${ROUTES.login}?error=configuration`);
  }

  const user = await getCachedVerifiedUser();

  if (!user) {
    redirect(`${ROUTES.login}?next=${encodeURIComponent(ROUTES.dashboard)}`);
  }

  if (!isEmailVerified(user)) {
    redirect(
      `${ROUTES.verifyEmail}?email=${encodeURIComponent(user.email ?? "")}`,
    );
  }

  const assurance = await getMfaAssurance();
  if (assurance?.requiresMfa) {
    redirect(
      `${ROUTES.login}?mfa=1&next=${encodeURIComponent(ROUTES.dashboard)}`,
    );
  }

  return user;
}
