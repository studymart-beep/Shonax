"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  savePayoutAccount,
  updateAccountSettings,
} from "@/lib/api/resources";
import {
  initialSettingsActionState,
  type SettingsActionState,
} from "@/lib/dashboard/settings";
import { ROUTES } from "@/lib/routes";
import { getVerifiedUser, isEmailVerified } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const LOGIN_REDIRECT = `${ROUTES.login}?next=${encodeURIComponent(
  ROUTES.dashboardSettings,
)}`;

async function requireSettingsUser() {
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

  return user;
}

function failure(
  message: string,
  fieldErrors: Record<string, string> = {},
): SettingsActionState {
  return {
    status: "error",
    message,
    fieldErrors,
  };
}

function success(message: string): SettingsActionState {
  return {
    status: "success",
    message,
    fieldErrors: {},
  };
}

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export async function updatePreferencesAction(
  _previousState: SettingsActionState = initialSettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requireSettingsUser();

  const payoutCurrency = String(formData.get("payoutCurrency") ?? "")
    .trim()
    .toUpperCase();
  const timezone = String(formData.get("timezone") ?? "").trim();

  const fieldErrors: Record<string, string> = {};

  if (!/^[A-Za-z]{3}$/.test(payoutCurrency)) {
    fieldErrors.payoutCurrency = "Choose a supported three-letter currency.";
  }

  if (!timezone) {
    fieldErrors.timezone = "Choose a time zone.";
  } else if (!isValidTimeZone(timezone)) {
    fieldErrors.timezone = "Choose a valid time zone.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return failure("Please fix the highlighted fields.", fieldErrors);
  }

  const result = await updateAccountSettings({ payoutCurrency, timezone });

  if (!result.ok) {
    return failure(
      result.reason === "not_configured"
        ? "The shared payment API is not configured for this deployment, so preferences cannot be saved."
        : result.message,
    );
  }

  revalidatePath(ROUTES.dashboardSettings);

  return success("Preferences saved.");
}

export async function updateNotificationsAction(
  _previousState: SettingsActionState = initialSettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requireSettingsUser();

  const notificationsEnabled = formData.get("notificationsEnabled") === "on";
  const notificationPreferences = {
    successfulPayments: formData.get("successfulPayments") === "on",
    failedPayments: formData.get("failedPayments") === "on",
    pendingPayments: formData.get("pendingPayments") === "on",
    accountUpdates: formData.get("accountUpdates") === "on",
    securityAlerts: formData.get("securityAlerts") === "on",
    email: formData.get("email") === "on",
    inApp: formData.get("inApp") === "on",
  };

  const result = await updateAccountSettings({
    notificationsEnabled,
    notificationPreferences,
  });

  if (!result.ok) {
    return failure(
      result.reason === "not_configured"
        ? "The shared payment API is not configured for this deployment, so notification preferences cannot be saved."
        : result.message,
    );
  }

  revalidatePath(ROUTES.dashboardSettings);

  return success(
    "Notification preferences saved. Email and in-app delivery are not active yet, so nothing will be sent.",
  );
}

export async function savePayoutAccountAction(
  _previousState: SettingsActionState = initialSettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requireSettingsUser();

  const bankName = String(formData.get("bankName") ?? "").trim();
  const accountNumber = String(formData.get("accountNumber") ?? "")
    .trim()
    .replace(/\s+/g, "");

  const fieldErrors: Record<string, string> = {};

  if (!bankName) {
    fieldErrors.bankName = "Bank name is required.";
  } else if (bankName.length > 200) {
    fieldErrors.bankName = "Bank name must be 200 characters or fewer.";
  }

  if (!accountNumber) {
    fieldErrors.accountNumber = "Account number is required.";
  } else if (!/^\d{6,30}$/.test(accountNumber)) {
    fieldErrors.accountNumber =
      "Use a valid bank account number (digits only).";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return failure("Please fix the highlighted fields.", fieldErrors);
  }

  const result = await savePayoutAccount({ bankName, accountNumber });

  if (!result.ok) {
    return failure(
      result.reason === "not_configured"
        ? "The shared payment API is not configured for this deployment, so the payout account cannot be connected."
        : result.message,
      result.code === "validation_error"
        ? { accountNumber: "Check the bank details and try again." }
        : {},
    );
  }

  revalidatePath(ROUTES.dashboardSettings);

  const verifiedName = result.data.payout?.verifiedAccountName;
  return success(
    verifiedName
      ? `Payout account connected for ${verifiedName}. Paystack onboarding is complete.`
      : "Payout account connected. Paystack onboarding is complete.",
  );
}
