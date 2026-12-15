import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

function refundEvent(overrides: Record<string, unknown> = {}) {
  return {
    providerEventId: "refund.processed:rf_test_1:processed",
    eventType: "refund.processed",
    paymentReference: "shx_test_reference",
    providerPaymentId: "pi_test_123",
    eventKind: "refund" as const,
    refundReference: "rf_test_1",
    refundId: "3018284",
    amountMinor: 2_000,
    currency: "USD",
    providerStatus: "processed",
    payload: {
      event: "refund.processed",
      data: {
        status: "processed",
        transaction_reference: "shx_test_reference",
        refund_reference: "rf_test_1",
        amount: "2000",
        currency: "USD",
      },
    },
    ...overrides,
  };
}

function disputeEvent(overrides: Record<string, unknown> = {}) {
  return {
    providerEventId: "charge.dispute.create:3456789:awaiting-merchant-feedback:",
    eventType: "charge.dispute.create",
    paymentReference: "shx_test_reference",
    providerPaymentId: "pi_test_123",
    eventKind: "dispute" as const,
    disputeId: "3456789",
    amountMinor: 5_000,
    currency: "USD",
    providerStatus: "awaiting-merchant-feedback",
    resolution: null,
    payload: {
      event: "charge.dispute.create",
      data: {
        id: 3456789,
        status: "awaiting-merchant-feedback",
        refund_amount: 5000,
        currency: "USD",
        transaction: { reference: "shx_test_reference" },
        message: "Customer did not authorise this transaction",
      },
    },
    ...overrides,
  };
}

test("a late refund webhook is processed even though the payment was already successful", async () => {
  const context = createTestContext({
    paymentStatus: "successful",
    webhookEvent: refundEvent() as never,
  });

  const response = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "refund.processed" });

  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.data.paymentStatus, "partially_refunded");

  // The refund was recorded from provider evidence, not dropped.
  const created = context.calls.adminCreateRefund as unknown[][];
  assert.equal(created?.length, 1);
  assert.equal((created[0]![0] as { status: string }).status, "succeeded");

  // Merchant settlement is reversed; the original payment is not erased.
  const adjustments = context.calls.insertFinancialAdjustments as unknown[][];
  assert.ok(adjustments?.length);
  const entries = adjustments.flat(2) as Array<{ party: string; amountMinor: number }>;
  const merchant = entries.find((entry) => entry.party === "merchant");
  const platform = entries.find((entry) => entry.party === "platform");
  assert.ok(merchant);
  assert.ok(platform);
  // 2000/5000 of the 125 commission is reversed; the merchant is debited the
  // rest of the refund, never the whole refund.
  assert.equal(platform!.amountMinor, -50);
  assert.equal(merchant!.amountMinor, -1_950);

  const marked = context.calls.markPaymentVerified as unknown[][];
  assert.equal(
    (marked.at(-1)![0] as { status: string }).status,
    "partially_refunded",
  );
});

test("a full refund marks the payment refunded and reverses the whole settlement", async () => {
  const context = createTestContext({
    paymentStatus: "successful",
    webhookEvent: refundEvent({ amountMinor: 5_000 }) as never,
  });

  const response = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "refund.processed" });

  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.data.paymentStatus, "refunded");

  const entries = (context.calls.insertFinancialAdjustments as unknown[][])
    .flat(2) as Array<{ party: string; amountMinor: number }>;
  const merchant = entries.find((entry) => entry.party === "merchant");
  const platform = entries.find((entry) => entry.party === "platform");
  // 1% commission (125) is reversed to the platform; the merchant loses 4875.
  assert.equal(platform?.amountMinor, -125);
  assert.equal(merchant?.amountMinor, -4_875);
});

test("a replayed refund webhook applies nothing twice", async () => {
  const context = createTestContext({
    paymentStatus: "successful",
    webhookEvent: refundEvent() as never,
  });

  const first = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "refund.processed" });
  const second = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "refund.processed" });

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(second.body.data.duplicate, true);
  assert.equal((context.calls.adminCreateRefund as unknown[][])?.length, 1);
  assert.equal((context.calls.insertFinancialAdjustments as unknown[][])?.length, 1);
});

test("a dispute holds the amount and a won dispute reverses the hold", async () => {
  const context = createTestContext({
    paymentStatus: "successful",
    webhookEvent: disputeEvent() as never,
  });

  const opened = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "charge.dispute.create" });

  assert.equal(opened.status, 200, JSON.stringify(opened.body));
  assert.equal(opened.body.data.paymentStatus, "disputed");
  assert.equal((context.calls.upsertDispute as unknown[][])?.length, 1);

  const holds = context.calls.insertFinancialAdjustments as unknown[][];
  assert.ok(holds?.length);
  const held = holds.flat(2) as Array<{ status: string; amountMinor: number }>;
  assert.ok(held.every((entry) => entry.status === "pending"));
  assert.ok(held.every((entry) => entry.amountMinor <= 0));

  // The same dispute is resolved in the merchant's favour.
  const resolvedContext = context;
  (resolvedContext.services.provider as unknown as {
    verifyWebhook: () => Promise<unknown>;
  }).verifyWebhook = async () =>
    disputeEvent({
      providerEventId: "charge.dispute.resolve:3456789:resolved:declined",
      eventType: "charge.dispute.resolve",
      providerStatus: "resolved",
      resolution: "declined",
    });

  const resolved = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "charge.dispute.resolve" });

  assert.equal(resolved.status, 200, JSON.stringify(resolved.body));
  const reversals = context.calls.setFinancialAdjustmentStatus as unknown[][];
  assert.ok(reversals?.length);
  assert.equal(reversals[0]![1], "reversed");

  const marked = context.calls.markPaymentVerified as unknown[][];
  assert.equal((marked.at(-1)![0] as { status: string }).status, "successful");
});

test("a late charge webhook never downgrades a refunded or disputed payment", async () => {
  for (const status of ["refunded", "partially_refunded", "disputed"]) {
    const context = createTestContext({ paymentStatus: status });

    const response = await request(context.app)
      .post("/api/v1/webhooks/payments/stripe")
      .send({ event: "charge.success" });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.paymentStatus, status);
    assert.equal(context.calls.markPaymentVerified, undefined);
  }
});

test("a lost dispute applies the hold instead of reversing it", async () => {
  const context = createTestContext({
    paymentStatus: "successful",
    webhookEvent: disputeEvent() as never,
  });

  await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "charge.dispute.create" });

  (context.services.provider as unknown as {
    verifyWebhook: () => Promise<unknown>;
  }).verifyWebhook = async () =>
    disputeEvent({
      providerEventId: "charge.dispute.resolve:3456789:resolved:merchant-accepted",
      eventType: "charge.dispute.resolve",
      providerStatus: "resolved",
      resolution: "merchant-accepted",
    });

  const resolved = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "charge.dispute.resolve" });

  assert.equal(resolved.status, 200, JSON.stringify(resolved.body));
  const statuses = context.calls.setFinancialAdjustmentStatus as unknown[][];
  assert.ok(statuses?.length);
  assert.equal(statuses[0]![1], "applied");
  // A lost dispute is not silently turned back into a successful payment.
  assert.equal(resolved.body.data.paymentStatus, "disputed");
});
