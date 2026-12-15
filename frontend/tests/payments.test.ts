import test from "node:test";
import assert from "node:assert/strict";
import type {
  CurrencyCatalog,
  FxQuote,
  SupportedCurrency,
} from "@shonax/backend/contracts";
import {
  buildPaymentLinkUrl,
  dateInputToExpiryIso,
  isoToDateInput,
  paymentLinkStatusLabel,
  resolveExpiryIso,
  truncateMiddle,
} from "../src/lib/payments/links";
import {
  chargeCurrencies,
  defaultChargeCurrency,
  formatCountdown,
  formatRate,
  isQuoteExpired,
  isSupportedChargeCurrency,
  secondsUntil,
} from "../src/lib/payments/checkout";
import { formatMinorCurrency, majorToMinor } from "../src/lib/dashboard/format";

function currency(code: string, enabled: boolean): SupportedCurrency {
  return {
    code,
    name: code,
    symbol: code,
    minorUnit: 2,
    checkoutEnabled: enabled,
    minimumMinor: enabled ? 100 : null,
  };
}

const catalog: CurrencyCatalog = {
  baseCurrency: "USD",
  rates: { USD: 1, NGN: 1600, GBP: 0.78 },
  source: "open-er-api",
  sourceTimestamp: "2026-12-12T00:00:00.000Z",
  fetchedAt: "2026-12-12T00:00:00.000Z",
  nextUpdateAt: null,
  stale: false,
  staleAfterMinutes: 1560,
  currencies: [
    currency("USD", true),
    currency("NGN", true),
    currency("EUR", false),
    currency("GBP", true),
  ],
  defaultCurrency: "USD",
  quoteTtlSeconds: 900,
  markupBps: 0,
  note: "Reference rates",
};

const quote: FxQuote = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  paymentLinkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  baseCurrency: "USD",
  baseAmountMinor: 5000,
  currency: "NGN",
  rate: 1600,
  markupBps: 0,
  convertedAmountMinor: 8_000_000,
  source: "open-er-api",
  sourceTimestamp: "2026-12-12T00:00:00.000Z",
  createdAt: "2026-12-12T00:00:00.000Z",
  expiresAt: "2026-12-12T00:15:00.000Z",
  minimumMinor: 5000,
};

test("public payment links are built from the configured site URL", () => {
  assert.equal(
    buildPaymentLinkUrl("https://shonax.com/", "lnk_abc"),
    "https://shonax.com/pay/lnk_abc",
  );
  assert.equal(
    buildPaymentLinkUrl("https://shonax.com", "lnk a/b"),
    "https://shonax.com/pay/lnk%20a%2Fb",
  );
  assert.equal(buildPaymentLinkUrl("", "lnk_abc"), null);
  assert.equal(buildPaymentLinkUrl(null, "lnk_abc"), null);
});

test("a link with a branded slug shares /p/<slug>; old links keep /pay/<code>", () => {
  assert.equal(
    buildPaymentLinkUrl("https://shonax.vercel.app/", {
      code: "lnk_abc",
      slug: "coursereg",
    }),
    "https://shonax.vercel.app/p/coursereg",
  );
  assert.equal(
    buildPaymentLinkUrl("https://shonax.vercel.app", {
      code: "lnk_abc",
      slug: null,
    }),
    "https://shonax.vercel.app/pay/lnk_abc",
  );
});

test("status labels are human readable and never invent success", () => {
  assert.equal(paymentLinkStatusLabel("active"), "Active");
  assert.equal(paymentLinkStatusLabel("disabled"), "Disabled");
  assert.equal(paymentLinkStatusLabel("expired"), "Expired");
});

test("expiry is date-only and ends at 23:59:59.999 in the account time zone", () => {
  assert.equal(dateInputToExpiryIso("2026-12-31"), "2026-12-31T23:59:59.999Z");
  assert.equal(
    dateInputToExpiryIso("2026-12-31", "Africa/Lagos"),
    "2026-12-31T22:59:59.999Z",
  );
  // DST is handled by the wall-clock conversion, not a fixed offset.
  assert.equal(
    dateInputToExpiryIso("2026-07-01", "America/New_York"),
    "2026-07-02T03:59:59.999Z",
  );
  assert.equal(
    dateInputToExpiryIso("2026-01-15", "America/New_York"),
    "2026-01-16T04:59:59.999Z",
  );
  assert.equal(dateInputToExpiryIso(""), null);
  assert.equal(dateInputToExpiryIso("not-a-date"), null);
  // Impossible calendar dates are rejected instead of rolling over.
  assert.equal(dateInputToExpiryIso("2026-02-31"), null);
  assert.equal(isoToDateInput("2026-12-31T10:15:00.000Z"), "2026-12-31");
  assert.equal(
    isoToDateInput("2026-12-31T22:59:59.999Z", "Africa/Lagos"),
    "2026-12-31",
  );
  // An unknown zone falls back to UTC instead of throwing.
  assert.equal(dateInputToExpiryIso("2026-12-31", "Not/AZone"), "2026-12-31T23:59:59.999Z");
});

test("an unchanged expiry date preserves the stored timestamp exactly", () => {
  const original = "2026-12-31T10:15:00.000Z";
  assert.equal(resolveExpiryIso("2026-12-31", original), original);
  assert.equal(
    resolveExpiryIso("2027-01-01", original),
    "2027-01-01T23:59:59.999Z",
  );
  assert.equal(resolveExpiryIso("", original), null);
  // The comparison uses the merchant's calendar date, not the UTC date.
  const lagosOriginal = "2026-12-31T22:30:00.000Z"; // 23:30 in Lagos
  assert.equal(
    resolveExpiryIso("2026-12-31", lagosOriginal, "Africa/Lagos"),
    lagosOriginal,
  );
});

test("only Paystack-enabled currencies can be charged", () => {
  assert.deepEqual(
    chargeCurrencies(catalog).map((item) => item.code),
    ["USD", "NGN", "GBP"],
  );
  assert.equal(isSupportedChargeCurrency(catalog, "GBP"), true);
  assert.equal(isSupportedChargeCurrency(catalog, "EUR"), false);
  assert.equal(isSupportedChargeCurrency(catalog, null), false);
});

test("the default charge currency prefers the link currency, then NGN", () => {
  assert.equal(defaultChargeCurrency(catalog, "GBP"), "GBP");
  assert.equal(defaultChargeCurrency(catalog, "EUR"), "NGN");
  assert.equal(
    defaultChargeCurrency(
      { ...catalog, currencies: [currency("USD", true), currency("GBP", true)] },
      "EUR",
    ),
    "USD",
  );
  assert.equal(
    defaultChargeCurrency({ ...catalog, currencies: [] }, "USD"),
    null,
  );
});

test("quote expiry and countdowns are deterministic", () => {
  const now = new Date("2026-12-12T00:10:00.000Z").getTime();
  assert.equal(isQuoteExpired(quote, now), false);
  assert.equal(secondsUntil(quote.expiresAt, now), 300);
  assert.equal(formatCountdown(300), "5:00");
  assert.equal(
    isQuoteExpired(quote, new Date("2026-12-12T00:15:00.000Z").getTime()),
    true,
  );
  assert.equal(formatCountdown(-3), "0:00");
});

test("rate display is readable and keeps the direction explicit", () => {
  assert.equal(formatRate(1600, "USD", "NGN"), "1 USD ≈ 1,600 NGN");
  assert.match(formatRate(0.000625, "NGN", "USD"), /^1 NGN ≈ 0\.0006 USD$/);
});

test("minor-unit formatting and parsing stay consistent", () => {
  assert.equal(formatMinorCurrency(5000, "USD"), "US$50.00");
  assert.equal(formatMinorCurrency(5000, "NGN"), "₦50.00");
  assert.equal(majorToMinor("50.00", "USD"), 5000);
  assert.equal(majorToMinor("50.001", "USD"), null);
  assert.equal(majorToMinor("0", "USD"), null);
});

test("long references can be shortened for display", () => {
  assert.equal(truncateMiddle("short", 48), "short");
  assert.equal(truncateMiddle("abcdefghijklmnopqrstuvwxyz", 10), "abcd…wxyz");
});
