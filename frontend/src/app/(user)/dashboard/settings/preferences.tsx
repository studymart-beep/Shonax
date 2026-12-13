"use client";

import { useActionState, useState } from "react";
import type {
  AccountSettings,
  SupportedCurrency,
  ThemePreference,
} from "@shonax/backend/contracts";
import { updatePreferencesAction } from "@/app/actions/settings";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { LightbulbIcon, SlidersIcon } from "@/components/ui/icons";
import { applyTheme } from "@/components/theme/theme-sync";
import { formatDashboardDate } from "@/lib/dashboard/format";
import { displayFormatFromSettings } from "@/lib/dashboard/format";
import {
  countryOptions,
  currencyDisplayOptions,
  dateFormatOptions,
  initialSettingsActionState,
  languageOptions,
  themeOptions,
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
  const [previewTheme, setPreviewTheme] = useState<ThemePreference | null>(null);
  const [state, formAction, pending] = useActionState(
    async (previousState: typeof initialSettingsActionState, formData: FormData) => {
      const result = await updatePreferencesAction(previousState, formData);

      // Revert the optimistic appearance preview if the save fails; on success
      // the revalidated settings become the new baseline.
      if (result.status === "error") {
        applyTheme(settings?.theme ?? "system");
      }
      setPreviewTheme(null);
      return result;
    },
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
            checkoutEnabled: false,
            minimumMinor: null,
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
          checkoutEnabled: false,
          minimumMinor: null,
        },
        ...currencyOptions,
      ];

  const currentTimezone = settings?.timezone ?? "UTC";
  const zones = timezoneOptions.some(
    (zone) => zone.value === currentTimezone,
  )
    ? timezoneOptions
    : [{ value: currentTimezone, label: currentTimezone }, ...timezoneOptions];

  const currentTheme = previewTheme ?? settings?.theme ?? "system";
  const currentCountry = settings?.country ?? "NG";
  const countries = countryOptions.some((c) => c.value === currentCountry)
    ? countryOptions
    : [{ value: currentCountry, label: currentCountry }, ...countryOptions];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-ink">Preferences</h2>
        <p className="mt-1 text-xs leading-5 text-ink/60">
          Appearance, region and formatting preferences are saved to your
          account and restored on every device you sign in to.
        </p>
      </div>

      {loadError ? (
        <Notice tone="warning" title="Preferences unavailable">
          <p>{loadError}</p>
          <p>
            Defaults are shown below. You can change them and save — saving
            retries loading and saving your preferences.
          </p>
        </Notice>
      ) : null}

      {catalogError ? (
        <Notice tone="warning" title="Currency catalog unavailable">
          <p>{catalogError}</p>
        </Notice>
      ) : null}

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
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand-text">
                <LightbulbIcon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-ink">Appearance</h3>
                <p className="mt-0.5 text-xs leading-5 text-ink/55">
                  Choose how SHONAX looks. System follows your device setting and
                  updates automatically.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {themeOptions.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-3.5 transition-colors has-[:checked]:border-brand has-[:checked]:bg-brand-soft/40"
                >
                  <input
                    type="radio"
                    name="theme"
                    value={option.value}
                    defaultChecked={currentTheme === option.value}
                    onChange={() => {
                      setPreviewTheme(option.value);
                      applyTheme(option.value);
                    }}
                    disabled={pending}
                    className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-ink">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-5 text-ink/55">
                      {option.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            {state.fieldErrors.theme ? (
              <p className="mt-1.5 text-xs text-accent-strong">
                {state.fieldErrors.theme}
              </p>
            ) : null}
          </div>

          <div className="rounded-2xl border border-line bg-ivory/40 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand-text">
                <SlidersIcon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Region and formatting
                </h3>
                <p className="mt-0.5 text-xs leading-5 text-ink/55">
                  These control how dates, numbers and defaults are presented.
                  They never change the currency or amount recorded on a
                  transaction.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="preference-language"
                  className="text-sm font-medium text-ink/70"
                >
                  Language
                </label>
                <select
                  id="preference-language"
                  name="language"
                  defaultValue={settings?.language ?? "en"}
                  disabled={pending}
                  className={selectClasses}
                  aria-describedby="preference-language-help"
                >
                  {languageOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p
                  id="preference-language-help"
                  className="mt-1.5 text-[11px] leading-5 text-ink/55"
                >
                  English is the only translated interface available today. More
                  languages can be added without changing your data.
                </p>
                {state.fieldErrors.language ? (
                  <p className="mt-1.5 text-xs text-accent-strong">
                    {state.fieldErrors.language}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="preference-country"
                  className="text-sm font-medium text-ink/70"
                >
                  Country or region
                </label>
                <select
                  id="preference-country"
                  name="country"
                  defaultValue={currentCountry}
                  disabled={pending}
                  className={selectClasses}
                  aria-describedby="preference-country-help"
                >
                  {countries.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p
                  id="preference-country-help"
                  className="mt-1.5 text-[11px] leading-5 text-ink/55"
                >
                  Used for regional presentation. It does not change your payout
                  or settlement account.
                </p>
                {state.fieldErrors.country ? (
                  <p className="mt-1.5 text-xs text-accent-strong">
                    {state.fieldErrors.country}
                  </p>
                ) : null}
              </div>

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
                  The default for new payment links. It does not change the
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
                  Used for displayed times and reporting. Records still store an
                  authoritative timestamp.
                </p>
                {state.fieldErrors.timezone ? (
                  <p className="mt-1.5 text-xs text-accent-strong">
                    {state.fieldErrors.timezone}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="preference-date-format"
                  className="text-sm font-medium text-ink/70"
                >
                  Date format
                </label>
                <select
                  id="preference-date-format"
                  name="dateFormat"
                  defaultValue={settings?.dateFormat ?? "system"}
                  disabled={pending}
                  className={selectClasses}
                >
                  {dateFormatOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {state.fieldErrors.dateFormat ? (
                  <p className="mt-1.5 text-xs text-accent-strong">
                    {state.fieldErrors.dateFormat}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="preference-currency-display"
                  className="text-sm font-medium text-ink/70"
                >
                  Currency display
                </label>
                <select
                  id="preference-currency-display"
                  name="currencyDisplay"
                  defaultValue={settings?.currencyDisplay ?? "symbol"}
                  disabled={pending}
                  className={selectClasses}
                  aria-describedby="preference-currency-display-help"
                >
                  {currencyDisplayOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label} ({option.example})
                    </option>
                  ))}
                </select>
                <p
                  id="preference-currency-display-help"
                  className="mt-1.5 text-[11px] leading-5 text-ink/55"
                >
                  Display only. The stored amount and currency code remain
                  authoritative.
                </p>
                {state.fieldErrors.currencyDisplay ? (
                  <p className="mt-1.5 text-xs text-accent-strong">
                    {state.fieldErrors.currencyDisplay}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <button
              type="submit"
              disabled={pending}
              className={buttonClasses("primary", "md")}
            >
              {pending ? "Saving…" : "Save preferences"}
            </button>
            <p className="text-[11px] leading-5 text-ink/55">
              {settings?.updatedAt
                ? `Last saved ${formatDashboardDate(
                    settings.updatedAt,
                    displayFormatFromSettings(settings),
                  )}.`
                : loadError
                  ? "Saved preferences could not be loaded; defaults are shown."
                  : "No preferences have been saved yet; defaults are shown."}
            </p>
          </div>
        </form>
    </div>
  );
}
