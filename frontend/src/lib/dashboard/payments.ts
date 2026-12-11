/**
 * Dashboard payment data boundary.
 *
 * SHONAX does not yet have payment, transaction or payout tables, and no
 * payment provider is connected. This module is the single integration point
 * the dashboard uses, so real data can be added later without changing the UI.
 *
 * It currently reports `unavailable` on purpose. Never replace this with
 * sample transactions, demo totals or generated chart data.
 */

export type RevenueRange = "daily" | "weekly" | "monthly";

export type RevenuePoint = {
  /** ISO timestamp for the start of the reporting bucket. */
  periodStart: string;
  /** Verified successful payment volume, in the currency's minor units. */
  amountMinor: number;
};

export type RevenueSeries = Record<RevenueRange, RevenuePoint[]>;

export const EMPTY_REVENUE_SERIES: RevenueSeries = {
  daily: [],
  weekly: [],
  monthly: [],
};

export type PaymentSummary = {
  currency: string;
  revenueMinor: number;
  successfulCount: number;
  pendingCount: number;
  failedCount: number;
  activeLinkCount: number;
};

export type PaymentStatus = "successful" | "pending" | "failed";

export type RecentTransaction = {
  id: string;
  reference: string;
  customerName: string;
  description: string;
  amountMinor: number;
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
    }
  | {
      state: "unavailable";
      reason: string;
    };

const UNAVAILABLE_REASON =
  "Payment tables and a payment provider are not connected yet, so no collection figures or transactions are shown.";

/**
 * Load the signed-in user's verified payment data.
 *
 * TODO(payments): query provider-verified payments scoped to the authenticated
 * user with RLS, then aggregate server-side. Totals must never be trusted from
 * the client and unverified payments must never count as revenue.
 */
export async function getDashboardPaymentData(): Promise<DashboardPaymentData> {
  return { state: "unavailable", reason: UNAVAILABLE_REASON };
}
