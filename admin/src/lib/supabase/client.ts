"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

let browserClient: SupabaseClient | undefined;

/**
 * Browser Supabase client using secure cookie-based session handling.
 * Created lazily so pages render even when Supabase env vars are absent;
 * auth actions surface a clear configuration error instead.
 */
export function getSupabaseBrowserClient(): SupabaseClient {
  if (browserClient) return browserClient;
  const { url, anonKey } = getSupabaseConfig();
  browserClient = createBrowserClient(url, anonKey, { isSingleton: true });
  return browserClient;
}
