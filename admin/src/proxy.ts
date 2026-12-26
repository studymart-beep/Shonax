import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

/**
 * Request-routing proxy (formerly middleware).
 *
 * Its only job is refreshing the Supabase session cookie so Server
 * Components always read a valid session. It performs no authorization
 * redirects: the console layout verifies the administrator role against the
 * SHONAX API, and the API enforces it again for every admin request.
 *
 * Supabase is only contacted when it is configured, so the login screen still
 * renders (with a configuration message) in a bare deployment.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  if (!isSupabaseConfigured()) return response;

  const supabase = createServerClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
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
      },
    },
  });

  // Validates the token with Supabase and rotates expired cookies. Never
  // trust the returned user for authorization here; the layout does the
  // role check against the backend.
  await supabase.auth.getUser();

  return response;
}

export const config = {
  matcher: ["/admin/:path*"],
};
