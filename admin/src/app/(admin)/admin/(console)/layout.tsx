import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ROUTES } from "@/lib/routes";
import { AdminShell } from "@/components/shell/admin-shell";

/**
 * Protected console: render on demand so the server-side Supabase
 * `getUser()` check runs on every request. It is never a prerendered
 * static page.
 *
 * This layout only proves a user is signed in. Admin authorization is
 * enforced by the shared backend APIs (`requireAdmin` + `user_roles`);
 * a signed-in non-admin reaches the console shell but the overview
 * fetch will be rejected server-side and shown as access-denied.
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

  return (
    <AdminShell user={{ name, email }}>{children}</AdminShell>
  );
}
