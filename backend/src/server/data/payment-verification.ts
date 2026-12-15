import type { PaymentStatus } from "../../contracts/index.js";

/**
 * Value to persist in `payments.verified_at` for a status transition.
 *
 * - `successful` records the moment the provider verified the payment.
 * - Refund and dispute statuses describe a payment that was already verified,
 *   so the original verification timestamp must be preserved. `undefined`
 *   means "leave the stored column untouched".
 * - Any other status clears it: the payment is not (or is no longer) verified.
 */
export function verifiedAtForStatus(
  status: PaymentStatus,
  nowIso: string,
): string | null | undefined {
  if (status === "successful") return nowIso;

  if (
    status === "refunded" ||
    status === "partially_refunded" ||
    status === "disputed"
  ) {
    return undefined;
  }

  return null;
}
