/**
 * Paystack subaccount identifiers are `ACCT_...` strings.
 *
 * Older SHONAX data could contain the numeric Paystack id instead. Such a
 * value can never be used as a split target, so it is treated as "not
 * connected" everywhere (checkout readiness, payment initialization) instead
 * of being sent to Paystack and failing at charge time.
 */
const PAYSTACK_SUBACCOUNT_PATTERN = /^ACCT_[A-Za-z0-9_]+$/;

export function normalizePaystackSubaccountCode(
  value: unknown,
): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim();
  return PAYSTACK_SUBACCOUNT_PATTERN.test(code) ? code : null;
}

/** Provider-neutral check for a stored settlement identifier. */
export function normalizeSettlementCode(
  providerName: string,
  value: unknown,
): string | null {
  if (providerName === "paystack") {
    return normalizePaystackSubaccountCode(value);
  }
  if (typeof value !== "string") return null;
  const code = value.trim();
  return code.length > 0 ? code : null;
}
