import type {
  PaymentLinkCurrencySummary,
  PaymentLinkSummary,
} from "../../contracts/index.js";

/**
 * One row returned by the `payment_link_summary` SQL function.
 *
 * Postgres `numeric`/`bigint` values can arrive as strings from PostgREST,
 * so every value is normalized through `toNumber`.
 */
export type PaymentLinkSummaryRpcRow = {
  currency?: unknown;
  successful_count?: unknown;
  partially_refunded_count?: unknown;
  refunded_count?: unknown;
  pending_count?: unknown;
  failed_count?: unknown;
  disputed_count?: unknown;
  gross_collected_minor?: unknown;
  refunded_minor?: unknown;
  net_collected_minor?: unknown;
};

function toNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Turn database-aggregated rows into the wire summary.
 *
 * The database returns at most one row per currency, so this mapping is not
 * affected by the number of underlying payments: counts above 1,000 are
 * already folded into the SQL totals and can never be truncated here.
 *
 * Currencies stay separate. Counts and monetary totals are independent.
 */
export function mapPaymentLinkSummaryRows(
  rows: PaymentLinkSummaryRpcRow[],
  totalLinks: number,
): PaymentLinkSummary {
  const collected: PaymentLinkCurrencySummary[] = rows
    .map((row) => ({
      currency: typeof row.currency === "string" ? row.currency : "",
      grossCollectedMinor: toNumber(row.gross_collected_minor),
      refundedMinor: toNumber(row.refunded_minor),
      netCollectedMinor: toNumber(row.net_collected_minor),
      successfulCount: toNumber(row.successful_count),
      partiallyRefundedCount: toNumber(row.partially_refunded_count),
      refundedCount: toNumber(row.refunded_count),
      pendingCount: toNumber(row.pending_count),
      failedCount: toNumber(row.failed_count),
      disputedCount: toNumber(row.disputed_count),
    }))
    .filter((row) => row.currency.length > 0)
    .sort((a, b) => a.currency.localeCompare(b.currency));

  const sum = (pick: (row: PaymentLinkCurrencySummary) => number) =>
    collected.reduce((total, row) => total + pick(row), 0);

  return {
    totalLinks: Math.max(0, toNumber(totalLinks)),
    successfulPayments: sum((row) => row.successfulCount),
    partiallyRefundedPayments: sum((row) => row.partiallyRefundedCount),
    refundedPayments: sum((row) => row.refundedCount),
    pendingPayments: sum((row) => row.pendingCount),
    failedPayments: sum((row) => row.failedCount),
    disputedPayments: sum((row) => row.disputedCount),
    collected,
    clicks: null,
  };
}
