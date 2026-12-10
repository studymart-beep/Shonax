import type { Metadata } from "next";
import { requireRole } from "@shonax/backend/auth/guards";
import { AdminShell } from "@/components/shell/admin-shell";

/**
 * Protected console: render on demand so the server-side role guard runs on
 * every request. It is never a prerendered static page.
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

export default async function AdminConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireRole("admin");

  return (
    <AdminShell user={session.user} isPreview={session.source === "preview"}>
      {children}
    </AdminShell>
  );
}
