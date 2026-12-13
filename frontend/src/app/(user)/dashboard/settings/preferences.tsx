"use client";

import { useActionState } from "react";
import type {
  AccountSettings,
  SupportedCurrency,
} from "@shonax/backend/contracts";
import { updatePreferencesAction } from "@/app/actions/settings";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { SlidersIcon } from "@/components/ui/icons";
import { formatDashboardDate } from "@/lib/dashboard/format";
import {
  initialSettingsActionState,
  timezoneOptions,
} from "@/lib/dashboard/settings";

const selectClasses =
  "mt-2 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink shadow-sm outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70";

export function PreferencesPage({
  settings,
  loadError,
  currencies,
  catalogError,
}: {
  settings: AccountSettings | null;
  loadError: string | null;
  currencies: SupportedCurrency[];
  catalogError: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    updatePreferencesAction,
    initialSettingsActionState,
  );

  const currentCurrency = settings?.payoutCurrency ?? "USD";
  const currencyOptions =
    currencies.length > 0
      ? currencies
      : [
          {
            code: currentCurrency,
            name: currentCurrency,
            symbol: currentCurrency,
            minorUnit: 2,
            paystackEnabled: false,
            paystackMinimumMinor: null,
          },
        ];
  const hasCurrentCurrency = currencyOptions.some(
    (currency) => currency.code === currentCurrency,
  );
  const options = hasCurrentCurrency
    ? currencyOptions
    : [
        {
          code: currentCurrency,
          name: currentCurrency,
          symbol: currentCurrency,
          minorUnit: 2,
          paystackEnabled: false,
          paystackMinimumMinor: null,
        },
        ...currencyOptions,
      ];

  const currentTimezone = settings?.timezone ?? "UTC";
  const zones = timezoneOptions.some(
    (zone) => zone.value === currentTimezone,
  )
    ? timezoneOptions
    : [{ value: currentTimezone, label: currentTimezone }, ...timezoneOptions];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-ink">Preferences</h2>
        <p className="mt-1 text-xs leading-5 text-ink/60">
          Manage the account preferences that are persisted by the SHONAX API.
        </p>
      </div>

      {loadError ? (
        <Notice tone="warning" title="Preferences unavailable">
          <p>{loadError}</p>
        </Notice>
      ) : null}

      {catalogError ? (
        <Notice tone="warning" title="Currency catalog unavailable">
          <p>{catalogError}</p>
        </Notice>
      ) : null}

      {settings ? (
        <form action={formAction} className="space-y-5">
          {state.status !== "idle" ? (
            <div aria-live="polite">
              <Notice
                tone={state.status === "success" ? "info" : "warning"}
                title={
                  state.status === "success"
                    ? "Preferences saved"
                    : "Could not save preferences"
                }
              >
                <p>{state.message}</p>
              </Notice>
            </div>
          ) : null}

          <div className="rounded-2xl border border-line bg-ivory/40 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand">
                <SlidersIcon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Currency and time zone
                </h3>
                <p className="mt-0.5 text-xs leading-5 text-ink/55">
                  These values are used by the dashboard and as the default
                  currency for new payment links.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="preference-currency"
                  className="text-sm font-medium text-ink/70"
                >
                  Default currency
                </label>
                <select
                  id="preference-currency"
                  name="payoutCurrency"
                  defaultValue={currentCurrency}
                  disabled={pending}
                  className={selectClasses}
                  aria-describedby="preference-currency-help"
                >
                  {options.map((currency) => (
                    <option key={currency.code} value={currency.code}>
                      {currency.code} — {currency.name}
                    </option>
                  ))}
                </select>
                <p
                  id="preference-currency-help"
                  className="mt-1.5 text-[11px] leading-5 text-ink/55"
                >
                  This is a display/default preference. It does not change the
                  settlement currency of payments that were already collected.
                </p>
                {state.fieldErrors.payoutCurrency ? (
                  <p className="mt-1.5 text-xs text-accent-strong">
                    {state.fieldErrors.payoutCurrency}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="preference-timezone"
                  className="text-sm font-medium text-ink/70"
                >
                  Time zone
                </label>
                <select
                  id="preference-timezone"
                  name="timezone"
                  defaultValue={currentTimezone}
                  disabled={pending}
                  className={selectClasses}
                  aria-describedby="preference-timezone-help"
                >
                  {zones.map((zone) => (
                    <option key={zone.value} value={zone.value}>
                      {zone.label}
                    </option>
                  ))}
                </select>
                <p
                  id="preference-timezone-help"
                  className="mt-1.5 text-[11px] leading-5 text-ink/55"
                >
                  Stored on your account for date and reporting presentation.
                </p>
                {state.fieldErrors.timezone ? (
                  <p className="mt-1.5 text-xs text-accent-strong">
                    {state.fieldErrors.timezone}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <Notice tone="info" title="Other display preferences are not available">
            <p>
              Appearance, language, date-format and region controls are not
              shown because this deployment has no backend persistence for
              them. Adding decorative controls that discard changes would be
              misleading.
            </p>
          </Notice>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <button
              type="submit"
              disabled={pending}
              className={buttonClasses("primary", "md")}
            >
              {pending ? "Saving…" : "Save preferences"}
            </button>
            <p className="text-[11px] leading-5 text-ink/55">
              {settings.updatedAt
                ? `Last saved ${formatDashboardDate(settings.updatedAt)}.`
                : "No preferences have been saved yet; defaults are shown."}
            </p>
          </div>
        </form>
      ) : null}
    </div>
  );
}
