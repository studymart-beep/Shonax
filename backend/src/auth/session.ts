import { cache } from "react";
import { cookies } from "next/headers";
import type { Role } from "./roles";
import {
  SESSION_COOKIE_NAME,
  isDevelopmentPreviewEnabled,
} from "./config";

export { SESSION_COOKIE_NAME } from "./config";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
};

export type ShonaxSession = {
  user: SessionUser;
  role: Role;
  /** Identifies whether the session came from a provider or local preview. */
  source: "provider" | "preview";
};

/**
 * Resolve the current server-side session.
 *
 * Authentication is intentionally NOT implemented in this foundation. The
 * cookie read keeps protected routes dynamically rendered, and any presented
 * token fails closed until a real provider can verify it.
 *
 * TODO(auth): verify SESSION_COOKIE_NAME against the shared authentication
 * service and load the role from the server-side datastore. Never trust a role
 * supplied by the browser.
 */
export const getSession = cache(async (): Promise<ShonaxSession | null> => {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!sessionToken) {
    return null;
  }

  // Fail closed: a token cannot be trusted until the provider is connected.
  return null;
});

const PREVIEW_USERS: Record<Role, SessionUser> = {
  user: {
    id: "preview-user",
    name: "Preview User",
    email: "preview.user@shonax.local",
  },
  admin: {
    id: "preview-admin",
    name: "Preview Admin",
    email: "preview.admin@shonax.local",
  },
};

/**
 * Development-only design preview.
 *
 * This is not authentication. It exists so the user and admin dashboards can be
 * reviewed before an identity provider is connected. It is impossible in a
 * production build and can be disabled with SHONAX_PREVIEW=false.
 */
export function getDevelopmentPreviewSession(role: Role): ShonaxSession | null {
  if (!isDevelopmentPreviewEnabled()) {
    return null;
  }

  return {
    user: PREVIEW_USERS[role],
    role,
    source: "preview",
  };
}
