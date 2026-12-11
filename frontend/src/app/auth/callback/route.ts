import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { ROUTES, safeRedirectPath } from "@/lib/routes";

/**
 * Supabase auth callback for email confirmation and password recovery links.
 * The one-time code is exchanged server-side; the resulting session is stored
 * in secure cookies by Supabase SSR.
 */
export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const type = requestUrl.searchParams.get("type") as EmailOtpType | null;
  const nextPath = safeRedirectPath(
    requestUrl.searchParams.get("next"),
    ROUTES.dashboard,
  );
  const isRecovery =
    type === "recovery" || nextPath === ROUTES.resetPassword;

  if (requestUrl.searchParams.get("error")) {
    return fail(request, isRecovery);
  }

  if (!isSupabaseConfigured()) {
    return redirectTo(request, `${ROUTES.login}?error=configuration`);
  }

  const supabase = await getSupabaseServerClient();

  try {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) return fail(request, isRecovery);
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type,
      });
      if (error) return fail(request, isRecovery);
    } else {
      return fail(request, isRecovery);
    }
  } catch {
    return fail(request, isRecovery);
  }

  return redirectTo(request, nextPath);
}

function fail(request: NextRequest, isRecovery: boolean) {
  return redirectTo(
    request,
    isRecovery
      ? `${ROUTES.forgotPassword}?error=expired`
      : `${ROUTES.login}?error=callback`,
  );
}

function redirectTo(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.url));
}
