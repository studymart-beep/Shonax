import type { RevenuePoint, RevenueRange, RevenueSeries } from "./payments";

/**
 * Pure dashboard metric helpers. Every value here is derived from records
 * returned by the shared API — nothing is estimated or fabricated.
 */

/** Periods offered by the Sales Overview chart, mapped to API series. */
export type SalesPeriod = "7d" | "30d" | "12w" | "12m";

export const SALES_PERIODS: { id: SalesPeriod; label: string }[] = [
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "12w", label: "Last 12 weeks" },
  { id: "12m", label: "Last 12 months" },
];

export function resolveSalesPeriod(value: string | string[] | undefined): SalesPeriod {
  const candidate = Array.isArray(value) ? value[0] : value;
  return SALES_PERIODS.some((period) => period.id === candidate)
    ? (candidate as SalesPeriod)
    : "30d";
}

export function salesPeriodLabel(period: SalesPeriod): string {
  return SALES_PERIODS.find((option) => option.id === period)?.label ?? "Last 30 days";
}

/**
 * Points for the selected chart period. The backend series already contains
 * exactly 30 daily, 12 weekly and 12 monthly buckets (zero-filled), so the
 * 7-day view is the trailing slice of the daily series.
 */
export function seriesForPeriod(
  series: RevenueSeries,
  period: SalesPeriod,
): { range: RevenueRange; points: RevenuePoint[] } {
  switch (period) {
    case "7d":
      return { range: "daily", points: series.daily.slice(-7) };
    case "12w":
      return { range: "weekly", points: series.weekly };
    case "12m":
      return { range: "monthly", points: series.monthly };
    case "30d":
    default:
      return { range: "daily", points: series.daily };
  }
}

/**
 * Success rate over eligible attempts (successful + pending + failed) in the
 * dashboard summary's currency scope — the same denominator the backend uses
 * for its pending/failed counts. Returns null when there are no attempts, so
 * the UI can show "—" instead of a misleading 0%.
 */
export function successRatePercent(input: {
  successfulCount: number;
  pendingCount: number;
  failedCount: number;
}): number | null {
  const denominator = input.successfulCount + input.pendingCount + input.failedCount;
  if (denominator <= 0) return null;
  return (input.successfulCount / denominator) * 100;
}

/** Total attempts behind a success rate, for the explanatory note. */
export function eligibleAttemptCount(input: {
  successfulCount: number;
  pendingCount: number;
  failedCount: number;
}): number {
  return input.successfulCount + input.pendingCount + input.failedCount;
}

export type DayBucket = { date: string; amountMinor: number; count: number };

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Bucket successful payments into the trailing `days` UTC calendar days
 * ending on the most recent payment date. Used for the per-link mini bar
 * chart so bars always describe that link's own fetched payments.
 */
export function bucketByDay(
  payments: { createdAt: string; amountMinor: number }[],
  days = 7,
): DayBucket[] {
  if (payments.length === 0) return [];

  const times = payments.map((payment) => new Date(payment.createdAt).getTime());
  const latest = Math.max(...times);
  if (!Number.isFinite(latest)) return [];

  const end = new Date(latest);
  end.setUTCHours(0, 0, 0, 0);

  const buckets: DayBucket[] = [];
  const byDay = new Map<string, DayBucket>();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(end.getTime() - offset * 86_400_000);
    const bucket: DayBucket = { date: dayKey(day), amountMinor: 0, count: 0 };
    buckets.push(bucket);
    byDay.set(bucket.date, bucket);
  }

  for (const payment of payments) {
    const bucket = byDay.get(dayKey(new Date(payment.createdAt)));
    if (!bucket) continue;
    bucket.amountMinor += payment.amountMinor;
    bucket.count += 1;
  }

  return buckets;
}
