import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";

/**
 * Request-scoped Supabase server client using Next.js cookies.
 * Never reuse across requests: React `cache` scopes the instance to one
 * render/request, so every helper in that request shares one client instead
 * of rebuilding it (and re-reading the cookie jar) per call.
 */
export const getSupabaseServerClient = cache(
  async (): Promise<SupabaseClient> => {
    const cookieStore = await cookies();
    const { url, anonKey } = getSupabaseConfig();

    return createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet, headers) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, {
                ...options,
                path: options?.path ?? "/",
                sameSite: "lax",
                secure: process.env.NODE_ENV === "production",
              });
            });
            // Supabase may include cache headers that must accompany cookie
            // writes on responses. In Server Components cookie writes throw and
            // are safely ignored; route handlers/server actions can persist them.
            void headers;
          } catch {
            // Server Components cannot mutate cookies. Proxy refreshes the
            // session and writes cookies on the response instead.
          }
        },
      },
    });
  },
);
