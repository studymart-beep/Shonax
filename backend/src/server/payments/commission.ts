/**
 * Commission calculation uses integer minor currency units and basis points.
 * Rounding is floored so the platform never accrues more than the configured
 * rate. Rates are configured server-side only.
 */
export function calculateCommissionMinor(
  grossAmountMinor: number,
  rateBps: number,
): number {
  if (!Number.isInteger(grossAmountMinor) || grossAmountMinor < 0) {
    throw new Error("grossAmountMinor must be a non-negative integer.");
  }
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10_000) {
    throw new Error("rateBps must be an integer between 0 and 10000.");
  }

  return Math.floor((grossAmountMinor * rateBps) / 10_000);
}
