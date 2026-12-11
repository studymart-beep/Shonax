import type { ShonaxProfile } from "@/lib/supabase/profile";

export type ProfileField = "full_name" | "phone" | "business_name";

export type ProfileUpdateState = {
  status: "idle" | "success" | "error";
  message: string;
  fieldErrors: Partial<Record<ProfileField, string>>;
};

export const initialProfileUpdateState: ProfileUpdateState = {
  status: "idle",
  message: "",
  fieldErrors: {},
};

export type ProfileCompletion = {
  percent: number;
  completed: number;
  total: number;
  missing: string[];
};

/**
 * Completion is based only on real profile/account fields. It is a guidance
 * indicator, not a permission or verification system.
 */
export function getProfileCompletion(
  profile: ShonaxProfile | null,
  emailVerified: boolean,
): ProfileCompletion {
  const checks = [
    { label: "Full name", done: Boolean(profile?.full_name?.trim()) },
    { label: "Phone number", done: Boolean(profile?.phone?.trim()) },
    ...(profile?.account_type === "business"
      ? [{ label: "Business name", done: Boolean(profile.business_name?.trim()) }]
      : []),
    { label: "Email verified", done: emailVerified },
  ];

  const completed = checks.filter((check) => check.done).length;
  const total = checks.length;

  return {
    completed,
    total,
    percent: total === 0 ? 100 : Math.round((completed / total) * 100),
    missing: checks.filter((check) => !check.done).map((check) => check.label),
  };
}
