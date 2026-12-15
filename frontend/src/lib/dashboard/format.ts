/** Shared, deterministic display formatters for dashboard data. */
import type {
  CurrencyDisplayPreference,
  DateFormatPreference,
  SupportedLanguage,
} from "@shonax/backend/contracts";

/**
 * Display-only preferences. Amounts and currency codes stored on a record stay
 * authoritative; these options only change how they are presented.
 */
export type DisplayFormatOptions = {
  language?: SupportedLanguage;
  country?: string;
  timezone?: string;
  dateFormat?: DateFormatPreference;
  currencyDisplay?: CurrencyDisplayPreference;
};

/**
 * Translate saved account settings into display-only formatter options.
 * Kept in this module (rather than the API-backed preferences helper) so client
 * components can use it without importing the server Supabase client.
 */
export function displayFormatFromSettings(
  settings:
    | {
        language: SupportedLanguage;
        country: string;
        timezone: string;
        dateFormat: DateFormatPreference;
        currencyDisplay: CurrencyDisplayPreference;
      }
    | null,
): DisplayFormatOptions {
  if (!settings) return {};

  return {
    language: settings.language,
    country: settings.country,
    timezone: settings.timezone,
    dateFormat: settings.dateFormat,
    currencyDisplay: settings.currencyDisplay,
  };
}

function resolveLocale(options?: DisplayFormatOptions): string {
  const language = options?.language;

  // SHONAX is a Nigerian platform: Naira amounts and dates default to en-NG.
  if (!language) return "en-NG";

  const country = options?.country;
  if (country && /^[A-Za-z]{2}$/.test(country)) {
    return `${language}-${country.toUpperCase()}`;
  }

  return language === "en" ? "en-NG" : language;
}

function resolveDateLocale(options?: DisplayFormatOptions): string {
  if (!options?.language) return "en-NG";
  return resolveLocale(options);
}

function resolveTimeZone(options?: DisplayFormatOptions): string {
  return options?.timezone?.trim() || "UTC";
}

/**
 * Currency codes use different minor-unit exponents (USD 2, JPY 0, KWD 3).
 * Resolve the exponent from Intl instead of assuming two decimal places.
 */
function getMinorUnitExponent(currency: string): number {
  try {
    return (
      new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

/**
 * Intl currency display for a record's own currency.
 *
 * With the default `en` locale, NGN renders as the text "NGN" when
 * currencyDisplay is "symbol". The naira sign (₦) requires "narrowSymbol",
 * so naira always uses ₦ regardless of the saved symbol/code preference.
 * Other currencies keep the merchant's preference.
 */
export function currencyDisplayFor(
  currency: string,
  preference?: CurrencyDisplayPreference,
): "narrowSymbol" | "symbol" | "code" {
  if (currency.toUpperCase() === "NGN") return "narrowSymbol";
  return preference ?? "symbol";
}

export function formatMinorCurrency(
  amountMinor: number,
  currency: string,
  options?: DisplayFormatOptions,
): string {
  const code = currency.toUpperCase();

  try {
    const exponent = getMinorUnitExponent(code);
    // Money always uses the Nigerian locale, regardless of a saved regional
    // preference, so Naira renders as ₦ and grouping is en-NG everywhere.
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: code,
      currencyDisplay: currencyDisplayFor(code, options?.currencyDisplay),
    }).format(amountMinor / 10 ** exponent);
  } catch {
    if (code === "NGN") {
      return `₦${(amountMinor / 100).toLocaleString("en-NG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    return `${code} ${(amountMinor / 100).toFixed(2)}`;
  }
}

/** Convert a user-entered major amount to integer minor units. */
export function majorToMinor(value: string, currency: string): number | null {
  const normalized = value.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;

  const exponent = getMinorUnitExponent(currency.toUpperCase());
  const [whole, fraction = ""] = normalized.split(".");
  if (fraction.length > exponent) return null;

  const padded = fraction.padEnd(exponent, "0");
  const minor = Number(`${whole}${padded}`);

  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

/** Convert integer minor units back to a major-unit input value (edit forms). */
export function minorToMajorInput(amountMinor: number, currency: string): string {
  const exponent = getMinorUnitExponent(currency.toUpperCase());
  return (amountMinor / 10 ** exponent).toFixed(exponent);
}

function dateParts(value: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone,
  }).formatToParts(value);

  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    day: read("day"),
    month: read("month"),
    year: read("year"),
  };
}

function formatDateWithPattern(
  value: Date,
  pattern: Exclude<DateFormatPreference, "system">,
  timeZone: string,
): string {
  const { day, month, year } = dateParts(value, timeZone);

  if (pattern === "DD/MM/YYYY") return `${day}/${month}/${year}`;
  if (pattern === "MM/DD/YYYY") return `${month}/${day}/${year}`;
  return `${year}-${month}-${day}`;
}

export function formatDashboardDateTime(
  value: string,
  options?: DisplayFormatOptions,
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const timeZone = resolveTimeZone(options);
  const locale = resolveDateLocale(options);
  const pattern = options?.dateFormat ?? "system";

  try {
    if (pattern === "system") {
      return new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone,
      }).format(date);
    }

    const datePart = formatDateWithPattern(date, pattern, timeZone);
    const timePart = new Intl.DateTimeFormat(locale, {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    }).format(date);

    return `${datePart}, ${timePart}`;
  } catch {
    // A stale or malformed time zone should never break a record row.
    return `${formatDateWithPattern(date, pattern === "system" ? "DD/MM/YYYY" : pattern, "UTC")}`;
  }
}

/**
 * Short relative label ("Today", "Yesterday", "3 days ago") for recent
 * records, falling back to the absolute dashboard date after 30 days.
 * Day boundaries are compared in the account time zone.
 */
export function formatRelativeDate(
  value: string,
  now: Date = new Date(),
  options?: DisplayFormatOptions,
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const timeZone = resolveTimeZone(options);
  const startOfDay = (d: Date) => {
    try {
      const { day, month, year } = dateParts(d, timeZone);
      return Date.UTC(Number(year), Number(month) - 1, Number(day));
    } catch {
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    }
  };

  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);

  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days > 1 && days < 30) return `${days} days ago`;
  return formatDashboardDate(value, options);
}

export function formatDashboardDate(
  value: string,
  options?: DisplayFormatOptions,
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const locale = resolveDateLocale(options);
  const timeZone = resolveTimeZone(options);
  const pattern = options?.dateFormat ?? "system";

  try {
    if (pattern === "system") {
      return new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone,
      }).format(date);
    }

    return formatDateWithPattern(date, pattern, timeZone);
  } catch {
    // Fall back to UTC if Intl rejects a stale or malformed time zone.
    if (pattern !== "system") {
      return formatDateWithPattern(date, pattern, "UTC");
    }

    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  }
}
