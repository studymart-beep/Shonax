import { ApiError } from "../errors.js";

/**
 * SHONAX operates in a single currency.
 *
 * Every new payment link, quote and transaction is denominated in Nigerian
 * Naira. Historical records in other currencies are still rendered with their
 * original currency and are never relabelled.
 */
export const PLATFORM_CURRENCY = "NGN" as const;
export const PLATFORM_CURRENCY_SYMBOL = "₦";
export const PLATFORM_LOCALE = "en-NG";

export function isPlatformCurrency(code: string | null | undefined): boolean {
  return (code ?? "").trim().toUpperCase() === PLATFORM_CURRENCY;
}

/** Reject any currency the platform no longer accepts, with a safe error. */
export function assertPlatformCurrency(
  code: string,
  context: { field?: string; action?: string } = {},
): void {
  if (isPlatformCurrency(code)) return;

  throw new ApiError(
    400,
    "currency_unsupported",
    `SHONAX only accepts payments in ${PLATFORM_CURRENCY} (${PLATFORM_CURRENCY_SYMBOL}). ` +
      `${code.toUpperCase()} is not supported${context.action ? ` for ${context.action}` : ""}.`,
    {
      requestedCurrency: code.toUpperCase(),
      supportedCurrencies: [PLATFORM_CURRENCY],
      ...(context.field ? { field: context.field } : {}),
    },
  );
}
