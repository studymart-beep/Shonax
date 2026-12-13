export type SettingsActionState = {
  status: "idle" | "success" | "error";
  message: string;
  fieldErrors: Record<string, string>;
};

export const initialSettingsActionState: SettingsActionState = {
  status: "idle",
  message: "",
  fieldErrors: {},
};

export type NotificationPreferenceKey =
  | "successfulPayments"
  | "failedPayments"
  | "pendingPayments"
  | "accountUpdates"
  | "securityAlerts";

export const notificationPreferenceOptions: {
  key: NotificationPreferenceKey;
  label: string;
  description: string;
}[] = [
  {
    key: "successfulPayments",
    label: "Successful payments",
    description: "When a customer completes a payment on one of your links.",
  },
  {
    key: "failedPayments",
    label: "Failed payments",
    description: "When a payment attempt does not complete successfully.",
  },
  {
    key: "pendingPayments",
    label: "Pending payments",
    description: "When a payment is created but has not settled yet.",
  },
  {
    key: "accountUpdates",
    label: "Account updates",
    description: "Profile, payout account and account-level changes.",
  },
  {
    key: "securityAlerts",
    label: "Security alerts",
    description: "Sign-in and account security notifications.",
  },
];

/**
 * A small, explicit list of IANA time zones. The backend accepts any valid
 * time-zone string; the settings UI offers the zones most relevant to current
 * merchants instead of silently applying an unsupported display locale.
 */
export const timezoneOptions: { value: string; label: string }[] = [
  { value: "UTC", label: "UTC (Coordinated Universal Time)" },
  { value: "Africa/Lagos", label: "Lagos (WAT)" },
  { value: "Africa/Accra", label: "Accra (GMT)" },
  { value: "Africa/Nairobi", label: "Nairobi (EAT)" },
  { value: "Africa/Johannesburg", label: "Johannesburg (SAST)" },
  { value: "Europe/London", label: "London (GMT/BST)" },
  { value: "Europe/Paris", label: "Paris (CET/CEST)" },
  { value: "America/New_York", label: "New York (ET)" },
  { value: "America/Chicago", label: "Chicago (CT)" },
  { value: "America/Los_Angeles", label: "Los Angeles (PT)" },
  { value: "Asia/Dubai", label: "Dubai (GST)" },
  { value: "Asia/Kolkata", label: "Kolkata (IST)" },
];

export function maskAccountNumber(value: string | null | undefined): string {
  if (!value) return "—";
  if (value.includes("*")) return value;
  const compact = value.replace(/\s+/g, "");
  if (compact.length <= 4) return "••••";
  return `•••• ${compact.slice(-4)}`;
}
