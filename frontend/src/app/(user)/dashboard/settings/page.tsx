import type { Metadata } from "next";
import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { PasswordResetCard } from "@/components/dashboard/password-reset-card";
import { ProfileForm } from "@/components/dashboard/profile-form";
import { RetryButton } from "@/components/dashboard/retry-button";
import { Badge, Notice } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { ROUTES } from "@/lib/routes";
import { formatDashboardDate } from "@/lib/dashboard/format";
import { isEmailVerified, requireVerifiedUser } from "@/lib/supabase/auth";
import { getCurrentProfile } from "@/lib/supabase/profile";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your SHONAX profile, password and session.",
  robots: { index: false, follow: false },
};

export default async function SettingsPage() {
  const user = await requireVerifiedUser();
  const profile = await getCurrentProfile();

  const email = user.email ?? profile?.email ?? "";
  const emailVerified = isEmailVerified(user);
  const accountType = profile?.account_type ?? null;

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Settings"
        description="Manage the profile details, password recovery and session options supported by your account."
        breadcrumbs={[{ label: "Settings" }]}
        badge={
          <Badge tone={emailVerified ? "neutral" : "accent"}>
            {emailVerified ? "Email verified" : "Verification pending"}
          </Badge>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.4fr_0.9fr]">
        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="text-base font-semibold text-ink">
            Profile information
          </h2>
          <p className="mt-1 text-xs leading-5 text-ink/60">
            Update the personal or business details the product lets you edit.
            Email, account type and verification are controlled by your account
            and cannot be changed here.
          </p>

          <div className="mt-5">
            {profile ? (
              <ProfileForm profile={profile} email={email} />
            ) : (
              <Notice tone="warning" title="Profile record unavailable">
                <p>
                  Your auth account is active, but the profile row could not be
                  loaded. This can be a temporary connection problem. Retry, and
                  if it continues, confirm the Supabase profiles migration has
                  been applied.
                </p>
                <RetryButton label="Retry profile" className="mt-3" />
              </Notice>
            )}
          </div>
        </section>

        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="text-base font-semibold text-ink">Account</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-4">
                <dt className="text-ink/55">Email</dt>
                <dd className="max-w-[62%] break-all text-right font-medium text-ink">
                  {email || "—"}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-ink/55">Account type</dt>
                <dd className="text-right font-medium capitalize text-ink">
                  {accountType ?? "—"}
                </dd>
              </div>
              {accountType === "business" || profile?.business_name?.trim() ? (
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink/55">Business name</dt>
                  <dd className="max-w-[62%] break-words text-right font-medium text-ink">
                    {profile?.business_name?.trim() || "—"}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-start justify-between gap-4">
                <dt className="text-ink/55">Verification</dt>
                <dd className="text-right">
                  <Badge tone={emailVerified ? "neutral" : "accent"}>
                    {emailVerified ? "Email verified" : "Pending"}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-ink/55">Member since</dt>
                <dd className="text-right font-medium text-ink">
                  {profile?.created_at
                    ? formatDashboardDate(profile.created_at)
                    : "—"}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="text-base font-semibold text-ink">
              Password &amp; security
            </h2>
            <div className="mt-3">
              <PasswordResetCard email={email} />
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="text-base font-semibold text-ink">Session</h2>
            <p className="mt-1 text-sm leading-6 text-ink/65">
              Sign out of this browser. You will need to sign in again to access
              your workspace.
            </p>
            <form action={logoutAction} className="mt-4">
              <button
                type="submit"
                className={buttonClasses("secondary", "md", "w-full")}
              >
                Sign out
              </button>
            </form>
            <Link
              href={ROUTES.home}
              className="mt-3 block text-center text-xs font-medium text-ink/60 transition-colors hover:text-brand"
            >
              Back to website
            </Link>
          </section>
        </div>
      </div>

      <Notice tone="info" title="Server-enforced permissions">
        Profile updates are validated on the server and restricted by Row Level
        Security to your own record. Only your full name, phone and business
        name are writable; privileged fields are rejected by the database grant.
      </Notice>
    </div>
  );
}
