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

test("the currency catalog offers Naira only", async () => {
  const { currencyService } = createTestContext();
  const catalog = await currencyService.getCatalog();

  assert.equal(catalog.baseCurrency, "NGN");
  assert.equal(catalog.defaultCurrency, "NGN");
  assert.equal(catalog.markupBps, 0);
  assert.equal(catalog.stale, false);
  assert.deepEqual(catalog.rates, { NGN: 1 });
  assert.equal(catalog.currencies.length, 1);
  const ngn = catalog.currencies[0]!;
  assert.equal(ngn.code, "NGN");
  assert.equal(ngn.symbol, "₦");
  assert.equal(ngn.checkoutEnabled, true);
  assert.equal(ngn.minimumMinor, 5000);
});

test("quotes lock the link amount in Naira", async () => {
  const { currencyService, link } = createTestContext();
  const quote = await currencyService.createQuote("owner-1", link, "NGN");

  assert.equal(quote.baseCurrency, "NGN");
  assert.equal(quote.baseAmountMinor, link.amountMinor);
  assert.equal(quote.currency, "NGN");
  assert.equal(quote.convertedAmountMinor, link.amountMinor);
  assert.equal(quote.rate, 1);
  assert.equal(quote.source, "identity");
  assert.equal(quote.markupBps, 0);
});

test("a foreign-currency payment link cannot create a quote", async () => {
  const { currencyService, link } = createTestContext();

  await assert.rejects(
    () =>
      currencyService.createQuote(
        "owner-1",
        { ...link, currency: "USD" },
        "NGN",
      ),
    isApiError("currency_unsupported"),
  );
});

test("the catalog and quotes never consult exchange rates", async () => {
  const { currencyService } = createTestContext({
    fxSourceTimestamp: new Date(Date.now() - 48 * 60 * 60_000).toISOString(),
  });

  // A stale rate source cannot affect an NGN-only platform.
  const catalog = await currencyService.getCatalog();
  assert.equal(catalog.currencies.length, 1);
  assert.equal(catalog.currencies[0]!.code, "NGN");
});

test("quotes reject unsupported currencies and amounts below the Paystack minimum", async () => {
  const { currencyService, link } = createTestContext();

  await assert.rejects(
    () => currencyService.createQuote("owner-1", link, "JPY"),
    isApiError("currency_unsupported"),
  );

  const cheap = { ...link, amountMinor: 1 };
  await assert.rejects(
    () => currencyService.createQuote("owner-1", cheap, "NGN"),
    isApiError("amount_below_minimum"),
  );
});

test("expired quotes cannot be used for checkout", async () => {
  const { currencyService, link, quotes } = createTestContext();
  const quote = await currencyService.createQuote("owner-1", link, "NGN");

  const stored = quotes.get(quote.id);
  assert.ok(stored);
  stored.expiresAt = new Date(Date.now() - 1000).toISOString();

  await assert.rejects(
    () => currencyService.validateQuoteForCheckout(quote.id, link),
    isApiError("fx_quote_expired"),
  );
});

test("quotes are bound to the exact link amount and link", async () => {
  const { currencyService, link } = createTestContext();
  const quote = await currencyService.createQuote("owner-1", link, "NGN");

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
        id: "another-link",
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
