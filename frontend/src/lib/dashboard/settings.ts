export type SettingsFormValues = {
  bankName?: string;
  accountNumber?: string;
};

export type SettingsActionState = {
  status: "idle" | "success" | "error";
  message: string;
  fieldErrors: Record<string, string>;
  /** Submitted values, echoed back so a failed attempt is not erased. */
  values?: SettingsFormValues;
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
  | "paymentLinkActivity"
  | "accountUpdates"
  | "securityAlerts"
  | "payoutAccount";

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
    key: "paymentLinkActivity",
    label: "Payment link activity",
    description: "When one of your payment links is created, edited or disabled.",
  },
  {
    key: "payoutAccount",
    label: "Payout account",
    description: "When your payout bank account is saved or confirmed.",
  },
  {
    key: "accountUpdates",
    label: "Account updates",
    description: "Profile and account-level changes.",
  },
  {
    key: "securityAlerts",
    label: "Security alerts",
    description: "Sign-in, two-step verification and account security events.",
  },
];

export const themeOptions: {
  value: "light" | "dark";
  label: string;
  description: string;
}[] = [
  { value: "light", label: "Light", description: "The SHONAX default appearance." },
  { value: "dark", label: "Dark", description: "Use the dark theme on this account." },
];

export const languageOptions: { value: "en"; label: string }[] = [
  { value: "en", label: "English" },
];

export const countryOptions: { value: string; label: string }[] = [
  { value: "NG", label: "Nigeria" },
  { value: "GH", label: "Ghana" },
  { value: "KE", label: "Kenya" },
  { value: "ZA", label: "South Africa" },
  { value: "GB", label: "United Kingdom" },
  { value: "US", label: "United States" },
  { value: "CA", label: "Canada" },
  { value: "DE", label: "Germany" },
  { value: "FR", label: "France" },
  { value: "AE", label: "United Arab Emirates" },
  { value: "IN", label: "India" },
];

export const dateFormatOptions: {
  value: "system" | "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";
  label: string;
}[] = [
  { value: "system", label: "System default" },
  { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
  { value: "MM/DD/YYYY", label: "MM/DD/YYYY" },
  { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
];

export function maskAccountNumber(value: string | null | undefined): string {
  if (!value) return "—";
  if (value.includes("*")) return value;
  const compact = value.replace(/\s+/g, "");
  if (compact.length <= 4) return "••••";
  return `•••• ${compact.slice(-4)}`;
}
