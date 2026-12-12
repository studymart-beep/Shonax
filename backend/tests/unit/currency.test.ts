import test from "node:test";
import assert from "node:assert/strict";
import { createTestContext } from "../helpers.js";
import type { ApiError } from "../../src/server/errors.js";

function isApiError(code: string) {
  return (error: unknown) =>
    error instanceof Error &&
    "code" in error &&
    (error as ApiError).code === code;
}

test("identity conversion returns the same minor amount", () => {
  const { currencyService } = createTestContext();
  assert.deepEqual(currencyService.convert(5000, "USD", "USD", {}), {
    rate: 1,
    amountMinor: 5000,
  });
});

test("cross-rate conversion uses USD-based rates with half-up rounding", () => {
  const { currencyService } = createTestContext();
  const rates = { USD: 1, NGN: 1600.125, GBP: 0.78 };

  const toNgn = currencyService.convert(1234, "USD", "NGN", rates);
  assert.equal(toNgn.rate, 1600.125);
  assert.equal(toNgn.amountMinor, Math.round(1234 * 1600.125));

  const fromNgn = currencyService.convert(1_000_000, "NGN", "USD", rates);
  assert.equal(fromNgn.amountMinor, Math.round(1_000_000 / 1600.125));

  const gbpToNgn = currencyService.convert(1000, "GBP", "NGN", rates);
  assert.equal(gbpToNgn.amountMinor, Math.round(1000 * (1600.125 / 0.78)));
});

test("conversion rejects currencies without a usable rate", () => {
  const { currencyService } = createTestContext();
  assert.throws(
    () => currencyService.convert(1000, "USD", "JPY", { USD: 1 }),
    isApiError("currency_unsupported"),
  );
  assert.throws(
    () => currencyService.convert(1000, "USD", "NGN", { USD: 1, NGN: 0 }),
    isApiError("currency_unsupported"),
  );
});

test("currency catalog marks Paystack support and staleness", async () => {
  const { currencyService } = createTestContext();
  const catalog = await currencyService.getCatalog();

  assert.equal(catalog.baseCurrency, "USD");
  assert.equal(catalog.defaultCurrency, "USD");
  assert.equal(catalog.markupBps, 0);
  assert.equal(catalog.stale, false);
  assert.ok(catalog.rates.USD);
  assert.ok(catalog.rates.NGN);
  const ngn = catalog.currencies.find((currency) => currency.code === "NGN");
  const eur = catalog.currencies.find((currency) => currency.code === "EUR");
  assert.equal(ngn?.paystackEnabled, true);
  assert.equal(ngn?.paystackMinimumMinor, 5000);
  assert.equal(eur?.paystackEnabled, false);
  assert.equal(eur?.paystackMinimumMinor, null);
});

test("identity quotes lock the link amount for supported currencies", async () => {
  const { currencyService, link } = createTestContext();
  const quote = await currencyService.createQuote("owner-1", link, "USD");

  assert.equal(quote.baseCurrency, "USD");
  assert.equal(quote.baseAmountMinor, 5000);
  assert.equal(quote.currency, "USD");
  assert.equal(quote.convertedAmountMinor, 5000);
  assert.equal(quote.rate, 1);
  assert.equal(quote.source, "identity");
  assert.equal(quote.markupBps, 0);
});

test("foreign-currency quotes use the provider rate and lock it", async () => {
  const { currencyService, link } = createTestContext();
  const quote = await currencyService.createQuote("owner-1", link, "NGN");

  assert.equal(quote.baseCurrency, "USD");
  assert.equal(quote.currency, "NGN");
  assert.equal(quote.rate, 1600);
  assert.equal(quote.convertedAmountMinor, 5000 * 1600);
  assert.equal(quote.source, "open-er-api");
});

test("stale reference rates cannot be locked into a new quote", async () => {
  const { currencyService, link } = createTestContext({
    fxSourceTimestamp: new Date(Date.now() - 48 * 60 * 60_000).toISOString(),
  });

  await assert.rejects(
    () => currencyService.createQuote("owner-1", link, "NGN"),
    isApiError("fx_rate_stale"),
  );
});

test("quotes reject unsupported currencies and amounts below the Paystack minimum", async () => {
  const { currencyService, link } = createTestContext();

  await assert.rejects(
    () => currencyService.createQuote("owner-1", link, "JPY"),
    isApiError("currency_unsupported"),
  );

  const cheap = { ...link, amountMinor: 1 };
  await assert.rejects(
    () => currencyService.createQuote("owner-1", cheap, "USD"),
    isApiError("amount_below_minimum"),
  );
});

test("expired quotes cannot be used for checkout", async () => {
  const { currencyService, link, quotes } = createTestContext();
  const quote = await currencyService.createQuote("owner-1", link, "USD");

  const stored = quotes.get(quote.id);
  assert.ok(stored);
  stored.expiresAt = new Date(Date.now() - 1000).toISOString();

  await assert.rejects(
    () => currencyService.validateQuoteForCheckout(quote.id, link),
    isApiError("fx_quote_expired"),
  );
});

test("quotes are bound to the exact link amount and currency", async () => {
  const { currencyService, link } = createTestContext();
  const quote = await currencyService.createQuote("owner-1", link, "USD");

  await assert.rejects(
    () =>
      currencyService.validateQuoteForCheckout(quote.id, {
        ...link,
        amountMinor: 6000,
      }),
    isApiError("fx_quote_invalid"),
  );

  await assert.rejects(
    () =>
      currencyService.validateQuoteForCheckout(quote.id, {
        ...link,
        currency: "NGN",
      }),
    isApiError("fx_quote_invalid"),
  );
});

test("totals are grouped per currency, never mixed", () => {
  const { currencyService } = createTestContext();
  const totals = currencyService.totalsByCurrency([
    { currency: "USD", amountMinor: 5000 },
    { currency: "NGN", amountMinor: 8000 },
    { currency: "USD", amountMinor: 2500 },
  ]);

  assert.deepEqual(totals, [
    { currency: "NGN", amountMinor: 8000, count: 1 },
    { currency: "USD", amountMinor: 7500, count: 2 },
  ]);
});
