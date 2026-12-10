import { requireRole } from "@shonax/backend/auth/guards";
import { UserShell } from "@/components/shell/user-shell";

/**
 * Authenticated workspace: render on demand so the server-side role guard can
 * read the session on every request. It is never a prerendered static page.
 */
export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireRole("user");

  return (
    <UserShell user={session.user} isPreview={session.source === "preview"}>
      {children}
    </UserShell>
  );
}
