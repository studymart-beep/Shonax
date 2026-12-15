"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import {
  savePayoutAccount,
  updateAccountSettings,
} from "@/lib/api/resources";
import { CACHE_TAGS } from "@/lib/cache-tags";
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
  values?: SettingsActionState["values"],
): SettingsActionState {
  return {
    status: "error",
    message,
    fieldErrors,
    ...(values ? { values } : {}),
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
  void _previousState;
  await requireSettingsUser();

  const payoutCurrency = String(formData.get("payoutCurrency") ?? "")
    .trim()
    .toUpperCase();
  const timezone = String(formData.get("timezone") ?? "").trim();
  const theme = String(formData.get("theme") ?? "").trim();
  const language = String(formData.get("language") ?? "").trim();
  const country = String(formData.get("country") ?? "")
    .trim()
    .toUpperCase();
  const dateFormat = String(formData.get("dateFormat") ?? "").trim();
  const currencyDisplay = String(formData.get("currencyDisplay") ?? "").trim();

  const fieldErrors: Record<string, string> = {};

  if (!/^[A-Za-z]{3}$/.test(payoutCurrency)) {
    fieldErrors.payoutCurrency = "Choose a supported three-letter currency.";
  }

  if (!timezone) {
    fieldErrors.timezone = "Choose a time zone.";
  } else if (!isValidTimeZone(timezone)) {
    fieldErrors.timezone = "Choose a valid time zone.";
  }

  if (theme !== "light" && theme !== "dark" && theme !== "system") {
    fieldErrors.theme = "Choose light, dark or system appearance.";
  }

  if (language !== "en") {
    fieldErrors.language = "Choose a supported language.";
  }

  if (!/^[A-Z]{2}$/.test(country)) {
    fieldErrors.country = "Choose a supported country or region.";
  }

  if (
    dateFormat !== "system" &&
    dateFormat !== "DD/MM/YYYY" &&
    dateFormat !== "MM/DD/YYYY" &&
    dateFormat !== "YYYY-MM-DD"
  ) {
    fieldErrors.dateFormat = "Choose a supported date format.";
  }

  if (currencyDisplay !== "symbol" && currencyDisplay !== "code") {
    fieldErrors.currencyDisplay = "Choose how currency amounts are shown.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return failure("Please fix the highlighted fields.", fieldErrors);
  }

  const result = await updateAccountSettings({
    payoutCurrency,
    timezone,
    theme: theme as "light" | "dark" | "system",
    language: language as "en",
    country,
    dateFormat: dateFormat as
      | "system"
      | "DD/MM/YYYY"
      | "MM/DD/YYYY"
      | "YYYY-MM-DD",
    currencyDisplay: currencyDisplay as "symbol" | "code",
  });

  if (!result.ok) {
    return failure(
      result.reason === "not_configured"
        ? "Preferences can't be saved right now. Please try again later."
        : result.message,
    );
  }

  revalidatePath(ROUTES.dashboardSettings);
  updateTag(CACHE_TAGS.accountSettings);

  return success("Preferences saved.");
}

export async function updateNotificationsAction(
  _previousState: SettingsActionState = initialSettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  void _previousState;
  await requireSettingsUser();

  const notificationsEnabled = formData.get("notificationsEnabled") === "on";
  const notificationPreferences = {
    successfulPayments: formData.get("successfulPayments") === "on",
    failedPayments: formData.get("failedPayments") === "on",
    pendingPayments: formData.get("pendingPayments") === "on",
    paymentLinkActivity: formData.get("paymentLinkActivity") === "on",
    accountUpdates: formData.get("accountUpdates") === "on",
    securityAlerts: formData.get("securityAlerts") === "on",
    payoutAccount: formData.get("payoutAccount") === "on",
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
        ? "Notification preferences can't be saved right now. Please try again later."
        : result.message,
    );
  }

  revalidatePath(ROUTES.dashboardSettings);
  revalidatePath(ROUTES.dashboardNotifications);
  updateTag(CACHE_TAGS.accountSettings);

  return success("Notification preferences saved.");
}

export async function savePayoutAccountAction(
  _previousState: SettingsActionState = initialSettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  void _previousState;
  await requireSettingsUser();

  const bankName = String(formData.get("bankName") ?? "").trim();
  const accountNumber = String(formData.get("accountNumber") ?? "")
    .trim()
    .replace(/\s+/g, "");
  const confirmChange = formData.get("confirmChange") === "on";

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
    return failure("Please fix the highlighted fields.", fieldErrors, {
      bankName,
      accountNumber,
    });
  }

  const result = await savePayoutAccount({
    bankName,
    accountNumber,
    confirmChange,
  });

  if (!result.ok) {
    return failure(
      result.reason === "not_configured"
        ? "Your settlement account can't be updated right now. Please try again later."
        : result.message,
      result.code === "validation_error"
        ? { accountNumber: "Check the bank details and try again." }
        : result.code === "confirmation_required"
          ? { confirmChange: "Confirm that you want to replace your settlement account." }
          : {},
      { bankName, accountNumber },
    );
  }

  revalidatePath(ROUTES.dashboardSettings);
  updateTag(CACHE_TAGS.payoutAccount);

  // Only report what the backend actually did.
  if (result.data.unchanged) {
    return success(
      "These bank details are already saved on your settlement account, so nothing was changed.",
    );
  }

  if (result.data.alreadyConnected) {
    return success(
      "Your settlement account is already connected, so no changes were made.",
    );
  }

  const verifiedName = result.data.payout?.verifiedAccountName;
  if (result.data.updated) {
    return success(
      verifiedName
        ? `Settlement bank account updated and verified for ${verifiedName}.`
        : "Settlement bank account updated and verified.",
    );
  }

  return success(
    verifiedName
      ? `Settlement account connected for ${verifiedName}. Your account is ready to receive settlements.`
      : "Settlement account connected. Your account is ready to receive settlements.",
  );
}
