"use client";

import { useState, type ComponentType, type SVGProps } from "react";
import type {
  AccountSettings,
  MfaStatus,
  PayoutAccountResponse,
  SettlementBank,
  SupportedCurrency,
} from "@shonax/backend/contracts";
import { ProfileForm } from "@/components/dashboard/profile-form";
import { RetryButton } from "@/components/dashboard/retry-button";
import { Notice } from "@/components/ui/feedback";
import {
  BellIcon,
  InfoIcon,
  ShieldCheckIcon,
  SlidersIcon,
  UserRoundIcon,
  WalletIcon,
} from "@/components/ui/icons";
import { displayFormatFromSettings } from "@/lib/dashboard/format";
import type { ShonaxProfile } from "@/lib/supabase/profile";
import { AboutPage } from "./about";
import { NotificationsPage } from "./notifications";
import { PaymentAccountPage } from "./payment-account";
import { PreferencesPage } from "./preferences";
import { SecurityPage } from "./security";

type SettingsSection =
  | "profile"
  | "payouts"
  | "security"
  | "notifications"
  | "preferences"
  | "about";

type SettingsIcon = ComponentType<SVGProps<SVGSVGElement>>;

const sections: {
  id: SettingsSection;
  label: string;
  shortLabel: string;
  icon: SettingsIcon;
}[] = [
  { id: "profile", label: "Profile", shortLabel: "Profile", icon: UserRoundIcon },
  {
    id: "payouts",
    label: "Payment Account",
    shortLabel: "Payments",
    icon: WalletIcon,
  },
  {
    id: "security",
    label: "Security",
    shortLabel: "Security",
    icon: ShieldCheckIcon,
  },
  {
    id: "notifications",
    label: "Notifications",
    shortLabel: "Alerts",
    icon: BellIcon,
  },
  {
    id: "preferences",
    label: "Preferences",
    shortLabel: "Preferences",
    icon: SlidersIcon,
  },
  { id: "about", label: "About SHONAX", shortLabel: "About", icon: InfoIcon },
];

function tabClasses(active: boolean) {
  return [
    "inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors sm:px-4 sm:text-sm",
    active
      ? "bg-brand text-on-brand shadow-sm"
      : "text-ink/65 hover:bg-ivory hover:text-brand-text",
  ].join(" ");
}

export function SettingsWorkspace({
  profile,
  email,
  settings,
  settingsError,
  payout,
  payoutError,
  banks,
  banksError,
  currencies,
  catalogError,
  mfa,
  mfaError,
}: {
  profile: ShonaxProfile | null;
  email: string;
  settings: AccountSettings | null;
  settingsError: string | null;
  payout: PayoutAccountResponse | null;
  payoutError: string | null;
  banks: SettlementBank[];
  banksError: string | null;
  currencies: SupportedCurrency[];
  catalogError: string | null;
  mfa: MfaStatus | null;
  mfaError: string | null;
}) {
  const [activeSection, setActiveSection] = useState<SettingsSection>("profile");
  const format = displayFormatFromSettings(settings);

  /**
   * WAI-ARIA tabs keyboard support. Only the active tab is in the tab order
   * (tabIndex=0), so without arrow keys the other sections would be
   * unreachable by keyboard.
   */
  function onTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const last = sections.length - 1;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    if (next === null) return;

    event.preventDefault();
    const target = sections[next]!;
    setActiveSection(target.id);
    document.getElementById(`settings-tab-${target.id}`)?.focus();
  }

  return (
    <div className="space-y-5">
      <div className="overflow-x-auto rounded-2xl border border-line bg-white p-1.5">
        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex min-w-max gap-1"
        >
          {sections.map((section, index) => {
            const Icon = section.icon;
            const active = activeSection === section.id;
            return (
              <button
                key={section.id}
                type="button"
                role="tab"
                id={`settings-tab-${section.id}`}
                aria-selected={active}
                aria-controls={
                  active ? `settings-panel-${section.id}` : undefined
                }
                tabIndex={active ? 0 : -1}
                onKeyDown={(event) => onTabKeyDown(event, index)}
                className={tabClasses(active)}
                onClick={() => setActiveSection(section.id)}
              >
                <Icon className="h-4 w-4" />
                <span className="sm:hidden">{section.shortLabel}</span>
                <span className="hidden sm:inline">{section.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <section
        id={`settings-panel-${activeSection}`}
        role="tabpanel"
        aria-labelledby={`settings-tab-${activeSection}`}
        tabIndex={0}
        className="rounded-2xl border border-line bg-white p-5 outline-none sm:p-6"
      >
        {activeSection === "profile" ? (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Profile information
              </h2>
              <p className="mt-1 text-xs leading-5 text-ink/60">
                Update the personal or business details the product lets you
                edit. Email, account type and verification are controlled by
                your account and cannot be changed here.
              </p>
            </div>

            {profile ? (
              <ProfileForm profile={profile} email={email} />
            ) : (
              <Notice tone="warning" title="Profile record unavailable">
                <p>
                  Your account is active, but your profile couldn’t be loaded.
                  This can be a temporary problem. Please retry in a moment.
                </p>
                <RetryButton label="Retry profile" className="mt-3" />
              </Notice>
            )}
          </div>
        ) : null}

        {activeSection === "payouts" ? (
          <PaymentAccountPage
            payout={payout}
            loadError={payoutError}
            banks={banks}
            banksError={banksError}
            format={format}
          />
        ) : null}

        {activeSection === "security" ? (
          <SecurityPage
            email={email}
            initialStatus={mfa}
            statusError={mfaError}
          />
        ) : null}

        {activeSection === "notifications" ? (
          <NotificationsPage settings={settings} loadError={settingsError} />
        ) : null}

        {activeSection === "preferences" ? (
          <PreferencesPage
            settings={settings}
            loadError={settingsError}
            currencies={currencies}
            catalogError={catalogError}
          />
        ) : null}

        {activeSection === "about" ? <AboutPage /> : null}
      </section>
    </div>
  );
}
