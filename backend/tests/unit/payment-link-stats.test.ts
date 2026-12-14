import test from "node:test";
import assert from "node:assert/strict";
import {
  mapPaymentLinkStatsRows,
  mapPaymentRowsToStats,
} from "../../src/server/data/payment-link-stats.js";

const LINK_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LINK_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

test("grouped stats rows are counted per link without mixing currencies", () => {
  const stats = mapPaymentLinkStatsRows([LINK_A], [
    {
      payment_link_id: LINK_A,
      status: "successful",
      currency: "USD",
      amount_minor: "5000",
      payment_count: "2",
      last_payment_at: "2026-12-10T10:00:00.000Z",
    },
    {
      payment_link_id: LINK_A,
      status: "successful",
      currency: "NGN",
      amount_minor: 100000,
      payment_count: 1,
      last_payment_at: "2026-12-11T10:00:00.000Z",
    },
    {
      payment_link_id: LINK_A,
      status: "pending",
      currency: "USD",
      amount_minor: 2500,
      payment_count: 3,
      last_payment_at: "2026-12-09T10:00:00.000Z",
    },
    {
      payment_link_id: LINK_A,
      status: "failed",
      currency: "USD",
      amount_minor: 2500,
      payment_count: 1,
      last_payment_at: "2026-12-08T10:00:00.000Z",
    },
  ]);

  const link = stats[LINK_A]!;
  assert.equal(link.successfulPayments, 3);
  assert.equal(link.pendingPayments, 3);
  assert.equal(link.failedPayments, 1);
  assert.deepEqual(link.collected, [
    { currency: "NGN", amountMinor: 100000, count: 1 },
    { currency: "USD", amountMinor: 5000, count: 2 },
  ]);
  assert.equal(link.lastPaymentAt, "2026-12-11T10:00:00.000Z");
});

test("links without payments receive an explicit empty stats entry", () => {
  const stats = mapPaymentLinkStatsRows([LINK_A, LINK_B], []);
  assert.deepEqual(stats[LINK_A], {
    paymentLinkId: LINK_A,
    successfulPayments: 0,
    pendingPayments: 0,
    failedPayments: 0,
    collected: [],
    lastPaymentAt: null,
  });
  assert.equal(stats[LINK_B]?.paymentLinkId, LINK_B);
});

test("rows for another link are ignored", () => {
  const stats = mapPaymentLinkStatsRows([LINK_A], [
    {
      payment_link_id: LINK_B,
      status: "successful",
      currency: "USD",
      amount_minor: 999,
      payment_count: 1,
      last_payment_at: "2026-12-10T10:00:00.000Z",
    },
  ]);
  assert.equal(stats[LINK_A]?.successfulPayments, 0);
  assert.equal(stats[LINK_B], undefined);
});

test("row fallback matches grouped statistics for the same payments", () => {
  const payments = [
    {
      payment_link_id: LINK_A,
      status: "successful",
      currency: "USD",
      amount_minor: 3000,
      created_at: "2026-12-10T10:00:00.000Z",
    },
    {
      payment_link_id: LINK_A,
      status: "successful",
      currency: "USD",
      amount_minor: 2000,
      created_at: "2026-12-11T10:00:00.000Z",
    },
    {
      payment_link_id: LINK_A,
      status: "processing",
      currency: "USD",
      amount_minor: 1500,
      created_at: "2026-12-09T10:00:00.000Z",
    },
    {
      payment_link_id: LINK_A,
      status: "cancelled",
      currency: "USD",
      amount_minor: 1500,
      created_at: "2026-12-08T10:00:00.000Z",
    },
  ];

  const grouped = mapPaymentLinkStatsRows([LINK_A], [
    {
      payment_link_id: LINK_A,
      status: "successful",
      currency: "USD",
      amount_minor: 5000,
      payment_count: 2,
      last_payment_at: "2026-12-11T10:00:00.000Z",
    },
    {
      payment_link_id: LINK_A,
      status: "processing",
      currency: "USD",
      amount_minor: 1500,
      payment_count: 1,
      last_payment_at: "2026-12-09T10:00:00.000Z",
    },
    {
      payment_link_id: LINK_A,
      status: "cancelled",
      currency: "USD",
      amount_minor: 1500,
      payment_count: 1,
      last_payment_at: "2026-12-08T10:00:00.000Z",
    },
  ]);

  assert.deepEqual(mapPaymentRowsToStats([LINK_A], payments), grouped);
});
