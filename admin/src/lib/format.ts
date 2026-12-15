/**
 * Formatting helpers shared by the admin console.
 *
 * Every amount from the API is an integer in minor currency units. Currency
 * totals are always rendered per currency and never added together.
 */

export function formatMoney(minor: number, currency: string): string {
  const code = (currency || "NGN").trim().toUpperCase();
  try {
    const formatter = new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: code,
      currencyDisplay: "symbol",
    });
    const exponent = formatter.resolvedOptions().maximumFractionDigits ?? 2;
    return formatter.format(minor / 10 ** exponent);
  } catch {
    return `${minor.toLocaleString("en-NG")} ${code}`;
  }
}

export function formatCount(value: number): string {
  return value.toLocaleString("en-NG");
}

export function formatPercentFromBps(bps: number): string {
  const percent = bps / 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(2)}%`;
}

const EPOCH_GUARD = Date.UTC(2000, 0, 1);

function isRealDate(value: string | null | undefined): value is string {
  if (!value) return false;
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time > EPOCH_GUARD;
}

export function formatDate(value: string | null | undefined): string {
  if (!isRealDate(value)) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

export function formatDateTime(value: string | null | undefined): string {
  if (!isRealDate(value)) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function formatStatusLabel(value: string): string {
  if (!value) return "Unknown";
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** Compact metadata rendering for audit entries. */
export function formatMetadata(
  metadata: Record<string, unknown>,
  maxEntries = 3,
): string {
  const entries = Object.entries(metadata).filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );
  if (entries.length === 0) return "—";

  return entries
    .slice(0, maxEntries)
    .map(([key, value]) => {
      const rendered =
        typeof value === "object"
          ? Array.isArray(value)
            ? `[${value.length} items]`
            : "{…}"
          : String(value);
      return `${key}: ${rendered}`;
    })
    .join(" · ");
}
