import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  isDevelopmentPreviewEnabled,
} from "@/server/auth/config";

/**
 * Request-routing guard (Next.js proxy, formerly middleware).
 *
 * This is a routing layer, NOT the authorization boundary. It turns the common
 * "anonymous request to a protected area" case into a real HTTP redirect before
 * any page shell streams. The authoritative role check still runs on the server
 * in each protected layout via requireRole().
 *
 * TODO(auth): verify the session token with the shared auth service here as
 * well. Do not trust the cookie's presence beyond this early redirect.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The admin sign-in screen is public.
  if (pathname === "/admin/login" || pathname.startsWith("/admin/login/")) {
    return NextResponse.next();
  }

  // The development preview is not authentication and only exists in dev.
  if (isDevelopmentPreviewEnabled()) {
    return NextResponse.next();
  }

  const isUserArea =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/");

  if (!isUserArea && !isAdminArea) {
    return NextResponse.next();
  }

  if (request.cookies.has(SESSION_COOKIE_NAME)) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = isAdminArea ? "/admin/login" : "/login";
  url.search = "";

  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*"],
};
