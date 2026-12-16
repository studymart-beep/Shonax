import type {
  DashboardSummary,
  PaymentStatus as ApiPaymentStatus,
  PayoutStatusTotal,
  RevenueRange,
  RevenueSeries,
  Transaction as ApiTransaction,
} from "@shonax/backend/contracts";
import { cacheLife, cacheTag } from "next/cache";
import {
  getDashboardOverview,
  getDashboardSummary,
} from "@/lib/api/resources";
import type { ApiResult } from "@/lib/api/client";
import { CACHE_TAGS } from "@/lib/cache-tags";

/**
 * Dashboard payment data boundary.
 *
 * The dashboard reads verified payment data from the shared SHONAX API.
 * Nothing here is generated: when the API is not configured or is unavailable,
 * the boundary reports `unavailable` and the UI shows an honest empty state.
 */

export type { RevenueRange };
export type { RevenueSeries };

export type RevenuePoint = {
  /** ISO timestamp for the start of the reporting bucket. */
  periodStart: string;
  /** Verified successful payment volume, in the currency's minor units. */
  amountMinor: number;
};

export type RevenueSeriesData = RevenueSeries;

export const EMPTY_REVENUE_SERIES: RevenueSeries = {
  daily: [],
  weekly: [],
  monthly: [],
};

export type PaymentSummary = DashboardSummary;

export type PaymentStatus = "successful" | "pending" | "failed";

export type RecentTransaction = {
  id: string;
  reference: string;
  customerName: string;
  description: string;
  amountMinor: number;
  /** Merchant allocation after the platform commission, when collected. */
  merchantAmountMinor?: number | null;
  currency: string;
  createdAt: string;
  status: PaymentStatus;
};

export type DashboardPaymentData =
  | {
      state: "ready";
      summary: PaymentSummary;
      series: RevenueSeries;
      transactions: RecentTransaction[];
      /** Per-currency payout totals; null when the aggregate is unavailable. */
      payouts: PayoutStatusTotal[] | null;
    }
  | {
      state: "unavailable";
      reason: string;
    };

function mapStatus(status: ApiPaymentStatus): PaymentStatus {
  if (status === "successful") return "successful";
  if (status === "pending" || status === "processing" || status === "requires_action") {
    return "pending";
  }
  return "failed";
}

export function mapTransaction(transaction: ApiTransaction): RecentTransaction {
  return {
    id: transaction.id,
    reference: transaction.reference,
    customerName: transaction.customerName,
    description: transaction.description,
    amountMinor: transaction.amountMinor,
    merchantAmountMinor: transaction.merchantAmountMinor ?? null,
    currency: transaction.currency,
    createdAt: transaction.createdAt,
    status: mapStatus(transaction.status),
  };
}

function unavailableReason(
  result: Extract<ApiResult<unknown>, { ok: false }>,
): string {
  if (result.reason === "not_configured") {
    return "Payment information is temporarily unavailable, so no collection figures are shown.";
  }

  if (result.reason === "unauthorized" || result.reason === "unauthenticated") {
    return "The payment API could not verify your session. Sign in again, then retry this page.";
  }

  return "Your payment data is temporarily unavailable. No sample figures are substituted.";
}

export type DashboardSummaryData =
  | { state: "ready"; summary: PaymentSummary }
  | { state: "unavailable"; reason: string };

/**
 * Counts-only boundary for the Payments page. The summary endpoint runs the
 * single aggregate RPC instead of building the full dashboard overview.
 */
export async function getDashboardSummaryData(): Promise<DashboardSummaryData> {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.payments);

  const result = await getDashboardSummary();
  if (!result.ok) {
    return { state: "unavailable", reason: unavailableReason(result) };
  }

  return { state: "ready", summary: result.data };
}

export async function getDashboardPaymentData(): Promise<DashboardPaymentData> {
  "use cache: private";
  // Verified figures only, and only for a very short window. The cached copy
  // is reused for 30 seconds, then the router checks the API again in the
  // background and updates the UI when the fresh response arrives.
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag(CACHE_TAGS.payments);
  cacheTag(CACHE_TAGS.paymentLinks);

  const result = await getDashboardOverview();

  if (!result.ok) {
    return { state: "unavailable", reason: unavailableReason(result) };
  }

  return {
    state: "ready",
    summary: result.data.summary,
    series: result.data.series,
    transactions: result.data.transactions.map(mapTransaction),
    payouts: result.data.payouts ?? null,
  };
}
