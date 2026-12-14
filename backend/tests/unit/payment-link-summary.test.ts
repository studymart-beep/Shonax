import test from "node:test";
import assert from "node:assert/strict";
import { mapPaymentLinkSummaryRows } from "../../src/server/data/payment-link-summary.js";

test("summary rows keep currencies separate and counts above 1,000", () => {
  const summary = mapPaymentLinkSummaryRows(
    [
      {
        currency: "NGN",
        successful_count: "700",
        partially_refunded_count: 2,
        refunded_count: 3,
        pending_count: 5,
        failed_count: 4,
        disputed_count: 0,
        gross_collected_minor: "125000000",
        refunded_minor: "25000000",
        net_collected_minor: "100000000",
      },
      {
        currency: "USD",
        successful_count: 450,
        partially_refunded_count: 0,
        refunded_count: 1,
        pending_count: 0,
        failed_count: 0,
        disputed_count: 1,
        gross_collected_minor: 98000,
        refunded_minor: 12000,
        net_collected_minor: 86000,
      },
    ],
    12,
  );

  assert.equal(summary.totalLinks, 12);
  // Counts are payment counts, independent from money.
  assert.equal(summary.successfulPayments, 1150);
  assert.equal(summary.partiallyRefundedPayments, 2);
  assert.equal(summary.refundedPayments, 4);
  assert.equal(summary.pendingPayments, 5);
  assert.equal(summary.failedPayments, 4);
  assert.equal(summary.disputedPayments, 1);
  assert.equal(summary.clicks, null);

  assert.deepEqual(
    summary.collected.map((row) => ({
      currency: row.currency,
      gross: row.grossCollectedMinor,
      refunded: row.refundedMinor,
      net: row.netCollectedMinor,
    })),
    [
      { currency: "NGN", gross: 125_000_000, refunded: 25_000_000, net: 100_000_000 },
      { currency: "USD", gross: 98_000, refunded: 12_000, net: 86_000 },
    ],
  );
});

test("a fully refunded payment can contribute zero net without losing its count", () => {
  const summary = mapPaymentLinkSummaryRows(
    [
      {
        currency: "NGN",
        successful_count: 0,
        partially_refunded_count: 1,
        refunded_count: 1,
        pending_count: 0,
        failed_count: 0,
        disputed_count: 0,
        gross_collected_minor: 15000,
        refunded_minor: 10000,
        net_collected_minor: 5000,
      },
    ],
    1,
  );

  assert.equal(summary.refundedPayments, 1);
  assert.equal(summary.partiallyRefundedPayments, 1);
  assert.equal(summary.collected[0]!.netCollectedMinor, 5000);
  assert.equal(summary.collected[0]!.refundedMinor, 10000);
});

test("missing or malformed aggregate values become zero instead of NaN", () => {
  const summary = mapPaymentLinkSummaryRows(
    [{ currency: "USD", successful_count: null, gross_collected_minor: "not-a-number" }],
    0,
  );

  assert.equal(summary.successfulPayments, 0);
  assert.equal(summary.collected[0]!.grossCollectedMinor, 0);
  assert.equal(summary.collected[0]!.netCollectedMinor, 0);
});
