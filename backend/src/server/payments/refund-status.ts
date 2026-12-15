export type NormalizedRefundStatus =
  | "pending"
  | "succeeded"
  | "failed"
  | "cancelled";

/**
 * Normalize a provider refund status onto the SHONAX refunds schema.
 *
 * `processed` is a success, not a pending state: Paystack marks the refund
 * processed when the money has been returned and the transaction becomes
 * reversed. `processing`, `pending` and `needs-attention` are still in flight.
 */
export function normalizeRefundStatus(status: string): NormalizedRefundStatus {
  switch (status.toLowerCase()) {
    case "processed":
    case "success":
    case "succeeded":
      return "succeeded";
    case "failed":
    case "error":
      return "failed";
    case "cancelled":
    case "canceled":
    case "reversed":
      return "cancelled";
    default:
      return "pending";
  }
}
