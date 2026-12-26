import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import {
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { ROUTES } from "@/lib/routes";

/**
 * Request-routing guard for the protected dashboard.
 *
 * Proxy runs for every navigation, including prefetches, so this is only an
 * optimistic cookie check: it reads the session already present in the request
 * cookies and never performs a network user lookup. The dashboard data layer
 * independently validates the user and email verification on the server
 * before rendering any protected content.
 */
export async function proxy(request: NextRequest) {
  // Fail closed. If the deployment has no Supabase configuration, never let a
  // protected route render its shell; send the visitor to the login screen with
  // a clear configuration message instead.
  if (!isSupabaseConfigured()) {
    return redirectToLogin(request, "error", "configuration");
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, {
            ...options,
            path: options?.path ?? "/",
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
          }),
        );
        Object.entries(headers).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  let user: User | null = null;

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    user = session?.user ?? null;
  } catch {
    // Auth could not be reached. Fail closed rather than rendering protected UI.
    return redirectToLogin(request, "error", "callback");
  }

  if (!user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = ROUTES.login;
    loginUrl.search = "";
    loginUrl.searchParams.set(
      "next",
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
    );
    return redirectWithCookies(loginUrl, response);
  }

  if (!user.email_confirmed_at && !user.confirmed_at) {
    const verifyUrl = request.nextUrl.clone();
    verifyUrl.pathname = ROUTES.verifyEmail;
    verifyUrl.search = "";
    verifyUrl.searchParams.set("email", user.email ?? "");
    return redirectWithCookies(verifyUrl, response);
  }

  return response;
}

function redirectToLogin(request: NextRequest, key: string, value: string) {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = ROUTES.login;
  loginUrl.search = "";
  loginUrl.searchParams.set(key, value);
  return redirectWithCookies(loginUrl);
}

function redirectWithCookies(url: URL, source?: NextResponse) {
  const redirect = NextResponse.redirect(url);
  redirect.headers.set("Cache-Control", "private, no-store");
  source?.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
