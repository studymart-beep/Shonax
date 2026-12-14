"use server";

import { revalidatePath, updateTag } from "next/cache";
import {
  completeMfaEnrollment,
  disableMfa,
  generateMfaRecoveryCodes,
  recoverMfaWithCode,
} from "@/lib/api/resources";
import type { ApiResult } from "@/lib/api/client";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { ROUTES } from "@/lib/routes";
import { getVerifiedUser } from "@/lib/supabase/auth";

export type MfaActionState =
  | { ok: true; message: string; codes?: string[]; recovered?: boolean }
  | { ok: false; message: string };

function failureMessage<T>(result: Extract<ApiResult<T>, { ok: false }>): string {
  if (result.reason === "not_configured") {
    return "Two-step verification settings are temporarily unavailable. Please try again later.";
  }
  if (result.code === "mfa_required") {
    return "Complete two-step verification first, then try again.";
  }
  if (result.reason === "unauthenticated") {
    return "Your session expired. Sign in again to continue.";
  }
  return result.message;
}

async function requireSignedIn(): Promise<MfaActionState | null> {
  const user = await getVerifiedUser();
  if (!user) {
    return { ok: false, message: "Sign in to manage two-step verification." };
  }
  return null;
}

export async function completeMfaEnrollmentAction(): Promise<MfaActionState> {
  const authError = await requireSignedIn();
  if (authError) return authError;

  const result = await completeMfaEnrollment();
  if (!result.ok) return { ok: false, message: failureMessage(result) };

  revalidatePath(ROUTES.dashboardSettings);
  updateTag(CACHE_TAGS.mfa);
  return {
    ok: true,
    message:
      "Two-step verification is now on. Generate backup recovery codes before you close this page.",
  };
}

export async function generateRecoveryCodesAction(): Promise<MfaActionState> {
  const authError = await requireSignedIn();
  if (authError) return authError;

  const result = await generateMfaRecoveryCodes();
  if (!result.ok) return { ok: false, message: failureMessage(result) };

  revalidatePath(ROUTES.dashboardSettings);
  updateTag(CACHE_TAGS.mfa);
  return {
    ok: true,
    message:
      "New backup recovery codes generated. Store them somewhere safe; each code can be used once.",
    codes: result.data.codes,
  };
}

export async function disableMfaAction(): Promise<MfaActionState> {
  const authError = await requireSignedIn();
  if (authError) return authError;

  const result = await disableMfa();
  if (!result.ok) return { ok: false, message: failureMessage(result) };

  revalidatePath(ROUTES.dashboardSettings);
  updateTag(CACHE_TAGS.mfa);
  return {
    ok: true,
    message:
      "Two-step verification is now off, and the authenticator was removed from this account.",
  };
}

export async function recoverMfaAction(code: string): Promise<MfaActionState> {
  const authError = await requireSignedIn();
  if (authError) return authError;

  if (!code.trim()) {
    return { ok: false, message: "Enter a recovery code." };
  }

  const result = await recoverMfaWithCode(code.trim().toUpperCase());
  if (!result.ok) return { ok: false, message: failureMessage(result) };

  if (!result.data.recovered) {
    return {
      ok: false,
      message:
        "That recovery code is not valid or has already been used. Check the code and try again.",
    };
  }

  revalidatePath(ROUTES.dashboardSettings);
  updateTag(CACHE_TAGS.mfa);
  return {
    ok: true,
    message:
      "Backup recovery code accepted. Two-step verification was removed — set up your authenticator again as soon as you can.",
    recovered: true,
  };
}
