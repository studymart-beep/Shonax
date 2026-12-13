import { NextResponse } from "next/server";

/**
 * Request-routing proxy (formerly middleware).
 *
 * This file intentionally performs no redirect. Authentication is checked
 * by the server-side `(console)` layout via Supabase `getUser()` on every
 * request, and admin authorization is enforced by the shared backend APIs.
 * The earlier `shonax_session` cookie check was removed: nothing ever set
 * that cookie, so it redirected every /admin request to the login screen
 * in a loop-prone way.
 *
 * The matcher is kept harmless so session-refresh logic can be added here
 * later without re-registering routes.
 */
export function proxy() {
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
