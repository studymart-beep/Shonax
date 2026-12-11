/** Shared, deterministic display formatters for dashboard data. */

/**
 * Currency codes use different minor-unit exponents (USD 2, JPY 0, KWD 3).
 * Resolve the exponent from Intl instead of assuming two decimal places.
 */
function getMinorUnitExponent(currency: string): number {
  try {
    return (
      new Intl.NumberFormat("en", {
        style: "currency",
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

export function formatMinorCurrency(
  amountMinor: number,
  currency: string,
): string {
  const code = currency.toUpperCase();

  try {
    const exponent = getMinorUnitExponent(code);
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
    }).format(amountMinor / 10 ** exponent);
  } catch {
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

export function formatDashboardDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
