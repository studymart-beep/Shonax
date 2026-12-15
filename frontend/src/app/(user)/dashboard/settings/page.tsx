import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { Badge } from "@/components/ui/feedback";
import {
  getMfaStatus,
  getPayoutAccount,
  getPublicCurrencyCatalog,
  getSettlementBanks,
} from "@/lib/api/resources";
import { getAccountSettingsCached } from "@/lib/dashboard/preferences";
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
  const [user, profile, settings, payout, catalog, mfa, banks] = await Promise.all([
    requireVerifiedUser(),
    getCurrentProfile(),
    getAccountSettingsCached(),
    getPayoutAccount(),
    getPublicCurrencyCatalog(),
    getMfaStatus(),
    getSettlementBanks(),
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
              ? "We couldn't load your settings right now. Please try again later."
              : settings.message
        }
        payout={payout.ok ? payout.data : null}
        payoutError={
          payout.ok
            ? null
            : payout.reason === "not_configured"
              ? "We couldn't load your settlement account right now. Please try again later."
              : payout.message
        }
        banks={banks.ok ? banks.data.banks : []}
        banksError={
          banks.ok
            ? (banks.data.message ?? null)
            : "The supported bank list could not be loaded. You can still enter your bank name."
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
              ? "Two-step verification settings are temporarily unavailable."
              : mfa.message
        }
      />
    </div>
  );
}
