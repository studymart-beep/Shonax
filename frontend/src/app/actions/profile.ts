"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { ProfileUpdateState } from "@/lib/dashboard/profile";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { ROUTES } from "@/lib/routes";
import {
  getMfaAssurance,
  getVerifiedUser,
  isEmailVerified,
} from "@/lib/supabase/auth";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const LOGIN_REDIRECT = `${ROUTES.login}?next=${encodeURIComponent(
  ROUTES.dashboardSettings,
)}`;

/**
 * Update only the profile fields the product allows a customer to edit.
 *
 * Email, account type, verification and timestamps are deliberately ignored
 * even if a client submits them. The database additionally enforces a
 * column-scoped UPDATE grant and Row Level Security.
 */
export async function updateProfileAction(
  _previousState: ProfileUpdateState,
  formData: FormData,
): Promise<ProfileUpdateState> {
  if (!isSupabaseConfigured()) {
    redirect(LOGIN_REDIRECT);
  }

  const user = await getVerifiedUser();
  if (!user) {
    redirect(LOGIN_REDIRECT);
  }

  if (!isEmailVerified(user)) {
    redirect(
      `${ROUTES.verifyEmail}?email=${encodeURIComponent(user.email ?? "")}`,
    );
  }

  // Profile writes go directly to Supabase (not through the API), so enforce
  // the same aal2 requirement here as the backend middleware does. Fail closed
  // when the assurance level cannot be determined.
  const assurance = await getMfaAssurance();
  if (!assurance || assurance.requiresMfa) {
    redirect(
      `${ROUTES.login}?mfa=1&next=${encodeURIComponent(ROUTES.dashboardSettings)}`,
    );
  }

  const profile = await getCurrentProfile();
  if (!profile) {
    return {
      status: "error",
      message:
        "We couldn't load your profile right now. Please try again later.",
      fieldErrors: {},
    };
  }

  const fullName = String(formData.get("full_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const businessName = String(formData.get("business_name") ?? "").trim();

  const fieldErrors: ProfileUpdateState["fieldErrors"] = {};

  if (!fullName) {
    fieldErrors.full_name = "Full name is required.";
  } else if (fullName.length > 120) {
    fieldErrors.full_name = "Full name must be 120 characters or fewer.";
  }

  if (!phone) {
    fieldErrors.phone = "Phone number is required.";
  } else if (phone.length > 40) {
    fieldErrors.phone = "Phone number must be 40 characters or fewer.";
  }

  // Business accounts must name their business. Individual accounts may
  // optionally add one later in Settings (registration always creates
  // Individual profiles); the length cap applies either way.
  if (businessName.length > 120) {
    fieldErrors.business_name =
      "Business name must be 120 characters or fewer.";
  } else if (profile.account_type === "business" && !businessName) {
    fieldErrors.business_name =
      "Business name is required for a business account.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  try {
    const supabase = await getSupabaseServerClient();
    const { data, error } = await supabase
      .from("profiles")
      .update({
        full_name: fullName,
        phone,
        business_name: businessName || null,
      })
      .eq("id", user.id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return {
        status: "error",
        message:
          "We could not save your profile. No changes were made. Please try again.",
        fieldErrors: {},
      };
    }
  } catch {
    return {
      status: "error",
      message:
        "We could not save your profile. No changes were made. Please try again.",
      fieldErrors: {},
    };
  }

  revalidatePath(ROUTES.dashboard, "layout");
  updateTag(CACHE_TAGS.profile);

  return {
    status: "success",
    message: "Profile updated successfully.",
    fieldErrors: {},
  };
}
