import type {
  DashboardSummary,
  PaymentStatus as ApiPaymentStatus,
  RevenueRange,
  RevenueSeries,
  Transaction as ApiTransaction,
} from "@shonax/backend/contracts";
import { getDashboardOverview } from "@/lib/api/resources";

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

export type PaymentStatus =
  | "successful"
  | "pending"
  | "failed"
  | "refunded"
  | "partially_refunded"
  | "disputed"
  | "cancelled";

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

function mapStatus(status: ApiPaymentStatus): PaymentStatus {
  if (status === "successful") return "successful";
  if (status === "pending" || status === "processing" || status === "requires_action") {
    return "pending";
  }
  if (status === "refunded") return "refunded";
  if (status === "partially_refunded") return "partially_refunded";
  if (status === "disputed") return "disputed";
  if (status === "cancelled") return "cancelled";
  return "failed";
}

const paymentStatusLabels: Record<PaymentStatus, string> = {
  successful: "Successful",
  pending: "Pending",
  failed: "Failed",
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
  disputed: "Disputed",
  cancelled: "Cancelled",
};

export function paymentStatusLabel(status: PaymentStatus): string {
  return paymentStatusLabels[status];
}

export function mapTransaction(transaction: ApiTransaction): RecentTransaction {
  return {
    id: transaction.id,
    reference: transaction.reference,
    customerName: transaction.customerName,
    description: transaction.description,
    amountMinor: transaction.amountMinor,
    currency: transaction.currency,
    createdAt: transaction.createdAt,
    status: mapStatus(transaction.status),
  };
}

export async function getDashboardPaymentData(): Promise<DashboardPaymentData> {
  const result = await getDashboardOverview();

  if (!result.ok) {
    if (result.reason === "not_configured") {
      return {
        state: "unavailable",
        reason:
          "Payment information is temporarily unavailable, so no collection figures are shown.",
      };
    }

    if (result.reason === "unauthorized" || result.reason === "unauthenticated") {
      return {
        state: "unavailable",
        reason:
          "The payment API could not verify your session. Sign in again, then retry this page.",
      };
    }

    return {
      state: "unavailable",
      reason:
        "Your payment data is temporarily unavailable. No sample figures are substituted.",
    };
  }

  return {
    state: "ready",
    summary: result.data.summary,
    series: result.data.series,
    transactions: result.data.transactions.map(mapTransaction),
  };
}
