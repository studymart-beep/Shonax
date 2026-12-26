import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ROUTES } from "@/lib/routes";
import { getAdminSession } from "@/lib/api/client";
import { AdminShell } from "@/components/shell/admin-shell";
import {
  AdminAccessDenied,
  AdminConsoleUnavailable,
} from "@/components/auth/admin-access-state";

/**
 * Protected console. Session reads happen on every request, so the route
 * blocks instead of prerendering a static shell.
 *
 * Two independent checks run here:
 *  1. Supabase `getUser()` proves the visitor is signed in.
 *  2. `GET /admin/session` proves the SHONAX backend resolved the admin role
 *     from `public.user_roles` for that access token.
 *
 * The second check is the authoritative one. A signed-in merchant is shown an
 * access-denied screen, and every data request is still re-authorized by the
 * backend (`requireAdmin`).
 */
export const instant = false;

export const metadata: Metadata = {
  title: {
    default: "Admin console",
    template: "%s | SHONAX Admin",
  },
  robots: {
    index: false,
    follow: false,
  },
};

function displayNameFromUser(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): { name: string; email: string } {
  const email = user.email ?? "";
  const metadataName = user.user_metadata?.full_name ?? user.user_metadata?.name;
  let name = "";
  if (typeof metadataName === "string" && metadataName.trim()) {
    name = metadataName.trim();
  } else if (email) {
    name = email.split("@")[0] || email;
  }
  return { name: name || "Admin", email };
}

export default async function AdminConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    redirect(ROUTES.adminLogin);
  }

  let user: User | null = null;

  try {
    const supabase = await getSupabaseServerClient();
    const {
      data: { user: verifiedUser },
    } = await supabase.auth.getUser();
    user = verifiedUser;
  } catch {
    user = null;
  }

  if (!user) {
    redirect(ROUTES.adminLogin);
  }

  const { name, email } = displayNameFromUser(user);
  const session = await getAdminSession();

  if (!session.ok) {
    if (session.status === 401) {
      redirect(ROUTES.adminLogin);
    }
    if (session.status === 403 && session.code === "mfa_required") {
      redirect(`${ROUTES.adminLogin}?mfa=1`);
    }
    if (session.status === 403) {
      return <AdminAccessDenied email={email} />;
    }
    return <AdminConsoleUnavailable email={email} message={session.message} />;
  }

  return <AdminShell user={{ name, email }}>{children}</AdminShell>;
}
