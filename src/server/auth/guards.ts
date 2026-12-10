import { redirect } from "next/navigation";
import type { Role } from "./roles";
import { getLoginRoute, getRoleHome } from "./roles";
import {
  getDevelopmentPreviewSession,
  getSession,
  type ShonaxSession,
} from "./session";

/**
 * Server-side role guard for protected layouts.
 *
 * This runs on the server before a protected layout renders. Hiding a link or a
 * button in the UI is never treated as an access control decision.
 *
 * TODO(auth): extend the same guard to API routes, server actions and any
 * data-access functions added by the shared backend.
 */
export async function requireRole(requiredRole: Role): Promise<ShonaxSession> {
  const session = await getSession();

  if (session) {
    if (session.role !== requiredRole) {
      redirect(getRoleHome(session.role));
    }

    return session;
  }

  const previewSession = getDevelopmentPreviewSession(requiredRole);

  if (previewSession) {
    return previewSession;
  }

  redirect(getLoginRoute(requiredRole));
}
