import type { Metadata } from "next";
import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { ProfileForm } from "@/components/dashboard/profile-form";
import { RetryButton } from "@/components/dashboard/retry-button";
import { Badge, Notice } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { ROUTES } from "@/lib/routes";
import { formatDashboardDate } from "@/lib/dashboard/format";
import { isEmailVerified, requireVerifiedUser } from "@/lib/supabase/auth";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { useState } from "react";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your SHONAX profile, password and session.",
  robots: { index: false, follow: false },
};

type SettingsSection =
  | "profile"
  | "payouts"
  | "security"
  | "notifications"
  | "preferences"
  | "about";

const sections: SettingsSection[] = ["profile", "payouts", "security", "notifications", "preferences", "about"];

const sectionLabels: Record<SettingsSection, string> = {
  profile: "Profile",
  payouts: "Payment Account",
  security: "Security",
  notifications: "Notifications",
  preferences: "Preferences",
  about: "About SHONAX",
};

const sectionIcons: Record<SettingsSection, string> = {
  profile: "User",
  payouts: "Wallet",
  security: "Shield",
  notifications: "Bell",
  preferences: "Sliders",
  about: "Info",
};

function tabClassName(active: boolean) {
  return [
    "flex-1 rounded-t-xl border-b-2 border-line",
    active ? "brand text-white" : "text-ink/60 hover:bg-ivory hover:text-brand",
  ].join(" ");
}

export default async function SettingsPage() {
  const user = await requireVerifiedUser();
  const profile = await getCurrentProfile();

  const email = user.email ?? profile?.email ?? "";
  const emailVerified = isEmailVerified(user);
  const accountType = profile?.account_type ?? null;

  // Parse section from URL pathname
  const pathname = typeof window !== "undefined" ? window.pathname ?? "/" : "/";
  const urlSections = pathname.split("/").filter((s) => s && !s.startsWith("?"));
  const urlSection: SettingsSection | undefined = sections.find(
    (s) => urlSections.includes(s) || urlSections.includes(`settings/${s}`),
  );

  const activeSection: SettingsSection = urlSection || "profile";
  const setActiveSection = (section: SettingsSection) => {
    // Update URL for deep linking
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", `/dashboard/settings/${section}`);
    }
  };

  // Load profile data
  useEffect(() => {
    // Ensure profile is loaded when component mounts
  }, [profile]);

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

      {/* Settings Navigation Tabs */}
      <div className="flex gap-2 sm:gap-2 border-b border-line pb-3 mb-4">
        {sections.map((section) => (
          <button
            key={section}
            type="button"
            className={tabClassName(activeSection === section)}
            aria-controls={`settings-section-${section}`}
            aria-selected={activeSection === section}
            onClick={() => setActiveSection(section)}
          >
            <span className="icon text-accent">{sectionIcons[section]}</span>
            <span className="label">{sectionLabels[section]}</span>
          </button>
        ))}
      </div>

      {/* Section Content Area */}
      <div className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <section id={`settings-section-${activeSection}`} className="space-y-6">
          {/* Profile Section */}
          {activeSection === "profile" && (
            <div>
              <h2 className="text-base font-semibold text-ink">
                Profile information
              </h2>
              <p className="mt-1 text-xs leading-5 text-ink/60">
                Update the personal or business details the product lets you edit.
                Email, account type and verification are controlled by your account
                and cannot be changed here.
              </p>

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
          )}

          {/* Payment Account Section */}
          {activeSection === "payouts" && (
            <div>
              <h2 className="text-base font-semibold text-ink">
                Payment Account
              </h2>
              <p className="mt-1 text-xs leading-5 text-ink/60">
                SHONAX commission: 1% per successful transaction. Merchant share: 99%
                before payment-provider processing fees. Actual settlement follows
                Paystack's applicable settlement process.
              </p>
              <p className="mt-1 text-xs leading-5 text-ink/60">
                Connect your bank account to receive payouts from payment links.
              </p>
              <Notice tone="warning">
                <p>Payment account functionality is under setup. Please check back later.</p>
              </Notice>
            </div>
          )}

          {/* Security Section */}
          {activeSection === "security" && (
            <div>
              <h2 className="text-base font-semibold text-ink">
                Security
              </h2>
              <p className="mt-1 text-xs leading-5 text-ink/60">
                Change your password and manage your security settings.
              </p>
              <Notice tone="info">
                <p>Two-factor login activity and session revocation are not yet supported.
                Use the existing Supabase authentication for password changes.</p>
              </Notice>
            </div>
          )}

          {/* Notifications Section */}
          {activeSection === "notifications" && (
            <div>
              <h2 className="text-base font-semibold text-ink">
                Notifications
              </h2>
              <p className="mt-1 text-xs leading-5 text-ink/60">
                Control your notification preferences.
              </p>
              <Notice tone="info">
                <p>Notification delivery infrastructure is not yet implemented. Preference
                storage is available; actual notification delivery will be added later.</p>
              </Notice>
            </div>
          )}

          {/* Preferences Section */}
          {activeSection === "preferences" && (
            <div>
              <h2 className="text-base font-semibold text-ink">
                Preferences
              </h2>
              <p className="mt-1 text-xs leading-5 text-ink/60">
                Set your display preferences.
              </p>
              <Notice tone="info">
                <p>Appearance and currency preferences are displayed but not yet persisted
                to the backend.</p>
              </Notice>
            </div>
          )}

          {/* About SHONAX Section */}
          {activeSection === "about" && (
            <div>
              <h2 className="text-base font-semibold text-ink">
                About SHONAX
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink/55">Official logo</dt>
                  <dd>
                    <img
                      src="/logo.svg"
                      alt="SHONAX logo"
                      className="h-8 w-auto"
                    />
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink/55">Description</dt>
                  <dd className="max-w-sm text-ink">
                    SHONAX brings payment links, collections, customers and payment
                    records into one focused workspace.
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink/55">App version</dt>
                  <dd>0.1.0</dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink/55">Help & Support</dt>
                  <dd>
                    <a href="/dashboard/help" className="text-brand hover:underline">
                      Visit help center
                    </a>
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink/55">Terms of Service</dt>
                  <dd>
                    <a href="/terms" className="text-brand hover:underline">
                      Read terms
                    </a>
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink/55">Privacy Policy</dt>
                  <dd>
                    <a href="/privacy" className="text-brand hover:underline">
                      Read privacy policy
                    </a>
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink/55">Contact Us</dt>
                  <dd>
                    <a href="/contact" className="text-brand hover:underline">
                      Contact support
                    </a>
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}