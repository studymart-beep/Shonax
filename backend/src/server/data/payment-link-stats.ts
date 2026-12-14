import type { PaymentLinkStats } from "../../contracts/index.js";

/**
 * Normalizers for the two ways per-link stats are read.
 *
 * The fast path is the `payment_link_stats` SQL aggregate (one grouped row per
 * link/status/currency). The fallback reads payment rows directly, for
 * databases where the migration has not been applied yet. Both produce the
 * same `PaymentLinkStats` shape as the previous in-memory aggregation.
 */
export type PaymentLinkStatsRpcRow = {
  payment_link_id?: unknown;
  status?: unknown;
  currency?: unknown;
  amount_minor?: unknown;
  payment_count?: unknown;
  last_payment_at?: unknown;
};

export type PaymentRowForStats = {
  payment_link_id?: unknown;
  status?: unknown;
  currency?: unknown;
  amount_minor?: unknown;
  created_at?: unknown;
};

function toNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function emptyStats(linkId: string): PaymentLinkStats {
  return {
    paymentLinkId: linkId,
    successfulPayments: 0,
    pendingPayments: 0,
    failedPayments: 0,
    collected: [],
    lastPaymentAt: null,
  };
}

function emptyResult(linkIds: string[]): Record<string, PaymentLinkStats> {
  const result: Record<string, PaymentLinkStats> = {};
  for (const id of linkIds) result[id] = emptyStats(id);
  return result;
}

function noteLastPayment(stats: PaymentLinkStats, value: string): void {
  if (!value) return;
  if (
    stats.lastPaymentAt === null ||
    new Date(value).getTime() > new Date(stats.lastPaymentAt).getTime()
  ) {
    stats.lastPaymentAt = value;
  }
}

function applyStatus(
  stats: PaymentLinkStats,
  status: string,
  currency: string,
  amountMinor: number,
  count: number,
  collected: Map<string, Map<string, { amountMinor: number; count: number }>>,
): void {
  if (status === "successful") {
    stats.successfulPayments += count;
    const byCurrency =
      collected.get(stats.paymentLinkId) ??
      new Map<string, { amountMinor: number; count: number }>();
    const current = byCurrency.get(currency) ?? { amountMinor: 0, count: 0 };
    current.amountMinor += amountMinor;
    current.count += count;
    byCurrency.set(currency, current);
    collected.set(stats.paymentLinkId, byCurrency);
    return;
  }

  if (
    status === "pending" ||
    status === "processing" ||
    status === "requires_action"
  ) {
    stats.pendingPayments += count;
    return;
  }

  if (status === "failed" || status === "cancelled") {
    stats.failedPayments += count;
  }
}

function finish(
  result: Record<string, PaymentLinkStats>,
  collected: Map<string, Map<string, { amountMinor: number; count: number }>>,
): Record<string, PaymentLinkStats> {
  for (const [linkId, byCurrency] of collected) {
    const stats = result[linkId];
    if (!stats) continue;
    stats.collected = [...byCurrency.entries()]
      .map(([currency, total]) => ({ currency, ...total }))
      .sort((a, b) => a.currency.localeCompare(b.currency));
  }
  return result;
}

/** Fast path: rows grouped by the `payment_link_stats` SQL function. */
export function mapPaymentLinkStatsRows(
  linkIds: string[],
  rows: PaymentLinkStatsRpcRow[],
): Record<string, PaymentLinkStats> {
  const result = emptyResult(linkIds);
  const collected = new Map<
    string,
    Map<string, { amountMinor: number; count: number }>
  >();

  for (const row of rows) {
    const linkId = toText(row.payment_link_id);
    const stats = result[linkId];
    if (!stats) continue;

    const count = toNumber(row.payment_count);
    noteLastPayment(stats, toText(row.last_payment_at));
    applyStatus(
      stats,
      toText(row.status),
      toText(row.currency),
      toNumber(row.amount_minor),
      count,
      collected,
    );
  }

  return finish(result, collected);
}

/** Fallback: individual payment rows, aggregated in application memory. */
export function mapPaymentRowsToStats(
  linkIds: string[],
  rows: PaymentRowForStats[],
): Record<string, PaymentLinkStats> {
  const result = emptyResult(linkIds);
  const collected = new Map<
    string,
    Map<string, { amountMinor: number; count: number }>
  >();

  for (const row of rows) {
    const linkId = toText(row.payment_link_id);
    const stats = result[linkId];
    if (!stats) continue;

    noteLastPayment(stats, toText(row.created_at));
    applyStatus(
      stats,
      toText(row.status),
      toText(row.currency),
      toNumber(row.amount_minor),
      1,
      collected,
    );
  }

  return finish(result, collected);
}
