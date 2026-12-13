import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { Badge } from "@/components/ui/feedback";
import {
  getAccountSettings,
  getMfaStatus,
  getPayoutAccount,
  getPublicCurrencyCatalog,
} from "@/lib/api/resources";
import { requireVerifiedUser } from "@/lib/supabase/auth";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { SettingsWorkspace } from "./settings-workspace";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your SHONAX profile, payout account, security and preferences.",
  robots: { index: false, follow: false },
};

export const instant = false;

export default async function SettingsPage() {
  const user = await requireVerifiedUser();

  const [profile, settings, payout, catalog, mfa] = await Promise.all([
    getCurrentProfile(),
    getAccountSettings(),
    getPayoutAccount(),
    getPublicCurrencyCatalog(),
    getMfaStatus(),
  ]);

  const email = user.email ?? profile?.email ?? "";

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Settings"
        description="Manage your profile, payout account, security, notifications and preferences."
        breadcrumbs={[{ label: "Settings" }]}
        badge={<Badge tone="neutral">Email verified</Badge>}
      />

      <SettingsWorkspace
        profile={profile}
        email={email}
        settings={settings.ok ? settings.data : null}
        settingsError={
          settings.ok
            ? null
            : settings.reason === "not_configured"
              ? "The shared payment API is not configured for this deployment. Preferences and notifications cannot be loaded or saved."
              : settings.message
        }
        payout={payout.ok ? payout.data : null}
        payoutError={
          payout.ok
            ? null
            : payout.reason === "not_configured"
              ? "The shared payment API is not configured for this deployment, so payout account details cannot be loaded."
              : payout.message
        }
        currencies={catalog.ok ? catalog.data.currencies : []}
        catalogError={
          catalog.ok
            ? null
            : "The supported currency catalog could not be loaded. Your saved currency is shown, but new currencies cannot be selected right now."
        }
        mfa={mfa.ok ? mfa.data : null}
        mfaError={
          mfa.ok
            ? null
            : mfa.reason === "not_configured"
              ? "Two-factor authentication is not configured for this deployment."
              : mfa.message
        }
      />
    </div>
  );
}
