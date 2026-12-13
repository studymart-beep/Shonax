import test from "node:test";
import assert from "node:assert/strict";
import type {
  CurrencyCatalog,
  FxQuote,
  SupportedCurrency,
} from "@shonax/backend/contracts";
import {
  buildPaymentLinkUrl,
  dateTimeLocalToIso,
  isoToDateTimeLocal,
  paymentLinkStatusLabel,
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
import {
  mapTransaction,
  paymentStatusLabel,
} from "../src/lib/dashboard/payments";
import type { Transaction } from "@shonax/backend/contracts";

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

test("status labels are human readable and never invent success", () => {
  assert.equal(paymentLinkStatusLabel("active"), "Active");
  assert.equal(paymentLinkStatusLabel("disabled"), "Disabled");
  assert.equal(paymentLinkStatusLabel("expired"), "Expired");
});

test("date-time values round-trip between ISO and datetime-local", () => {
  const local = "2026-12-20T14:30";
  const iso = dateTimeLocalToIso(local);
  assert.ok(iso);
  assert.equal(isoToDateTimeLocal(iso), local);
  assert.equal(dateTimeLocalToIso(""), null);
  assert.equal(dateTimeLocalToIso("not-a-date"), null);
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
  assert.equal(formatMinorCurrency(5000, "USD"), "$50.00");
  assert.equal(majorToMinor("50.00", "USD"), 5000);
  assert.equal(majorToMinor("50.001", "USD"), null);
  assert.equal(majorToMinor("0", "USD"), null);
});

test("transaction statuses keep distinct labels instead of collapsing to failed", () => {
  const base: Transaction = {
    id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    reference: "ref_1",
    customerName: "Ada",
    description: "Payment",
    amountMinor: 100,
    currency: "USD",
    createdAt: "2026-12-12T00:00:00.000Z",
    status: "successful",
  };
  const cases: { api: Transaction["status"]; mapped: string; label: string }[] = [
    { api: "successful", mapped: "successful", label: "Successful" },
    { api: "pending", mapped: "pending", label: "Pending" },
    { api: "processing", mapped: "pending", label: "Pending" },
    { api: "requires_action", mapped: "pending", label: "Pending" },
    { api: "failed", mapped: "failed", label: "Failed" },
    { api: "refunded", mapped: "refunded", label: "Refunded" },
    {
      api: "partially_refunded",
      mapped: "partially_refunded",
      label: "Partially refunded",
    },
    { api: "disputed", mapped: "disputed", label: "Disputed" },
    { api: "cancelled", mapped: "cancelled", label: "Cancelled" },
  ];
  for (const { api, mapped, label } of cases) {
    const transaction = mapTransaction({ ...base, status: api });
    assert.equal(transaction.status, mapped);
    assert.equal(paymentStatusLabel(transaction.status), label);
  }
});

test("long references can be shortened for display", () => {
  assert.equal(truncateMiddle("short", 48), "short");
  assert.equal(truncateMiddle("abcdefghijklmnopqrstuvwxyz", 10), "abcd…wxyz");
});
