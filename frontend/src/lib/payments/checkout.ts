import type {
  CurrencyCatalog,
  FxQuote,
  SupportedCurrency,
} from "@shonax/backend/contracts";

/** Currencies the buyer may actually be charged in on this deployment. */
export function chargeCurrencies(catalog: CurrencyCatalog): SupportedCurrency[] {
  return catalog.currencies.filter((currency) => currency.checkoutEnabled);
}

/**
 * Choose the initial display currency.
 *
 * The link currency is preferred when it can be charged directly, because that avoids
 * an unnecessary conversion. Otherwise prefer NGN, then the first enabled
 * currency. The server still issues and locks the quote.
 */
export function defaultChargeCurrency(
  catalog: CurrencyCatalog,
  linkCurrency: string,
): string | null {
  const enabled = chargeCurrencies(catalog);
  if (enabled.length === 0) return null;

  const link = linkCurrency.toUpperCase();
  if (enabled.some((currency) => currency.code === link)) return link;

  const ngn = enabled.find((currency) => currency.code === "NGN");
  if (ngn) return ngn.code;

  return enabled[0]?.code ?? null;
}

export function findCurrency(
  catalog: CurrencyCatalog,
  code: string,
): SupportedCurrency | null {
  return (
    catalog.currencies.find((currency) => currency.code === code.toUpperCase()) ??
    null
  );
}

export function isQuoteExpired(quote: FxQuote, now = Date.now()): boolean {
  const expiresAt = new Date(quote.expiresAt).getTime();
  return !Number.isFinite(expiresAt) || expiresAt <= now;
}

export function secondsUntil(isoTimestamp: string, now = Date.now()): number {
  const target = new Date(isoTimestamp).getTime();
  if (!Number.isFinite(target)) return 0;
  return Math.max(0, Math.ceil((target - now) / 1_000));
}

export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const remainder = safe % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

/** Human-readable cross rate, e.g. 1 USD ≈ 1,600.00 NGN. */
export function formatRate(
  rate: number,
  baseCurrency: string,
  quoteCurrency: string,
): string {
  const formatted = new Intl.NumberFormat("en-NG", {
    maximumFractionDigits: rate >= 100 ? 2 : 4,
  }).format(rate);
  return `1 ${baseCurrency} ≈ ${formatted} ${quoteCurrency}`;
}

export function isSupportedChargeCurrency(
  catalog: CurrencyCatalog,
  code: string | null,
): boolean {
  if (!code) return false;
  return chargeCurrencies(catalog).some(
    (currency) => currency.code === code.toUpperCase(),
  );
}
