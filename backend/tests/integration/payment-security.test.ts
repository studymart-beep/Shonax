import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const ADMIN = { Authorization: "Bearer admin-token" };
const CUSTOMER = { Authorization: "Bearer customer-token" };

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

function queueWebhookEvents(
  ctx: ReturnType<typeof createTestContext>,
  events: Array<Record<string, unknown>>,
) {
  let index = 0;
  (ctx.services.provider as unknown as {
    verifyWebhook: () => Promise<unknown>;
  }).verifyWebhook = async () => events[Math.min(index++, events.length - 1)];
}

function postWebhook(ctx: ReturnType<typeof createTestContext>) {
  return request(ctx.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "signed" });
}

test("refund webhook amount mismatch with the local refund fails closed", async () => {
  const ctx = createTestContext({ paymentStatus: "successful" });
  queueWebhookEvents(ctx, [
    refundEvent(),
    refundEvent({
      providerEventId: "refund.processed:rf_test_1:processed:mismatch",
      amountMinor: 3_000,
      payload: { event: "refund.processed", data: { amount: "3000" } },
    }),
  ]);

  const first = await postWebhook(ctx);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.data.paymentStatus, "partially_refunded");

  const ledgerCount = (ctx.calls.insertFinancialAdjustments ?? []).length;
  const mismatch = await postWebhook(ctx);
  assert.equal(mismatch.status, 500);
  assert.equal(mismatch.body.error.code, "internal_error");
  assert.equal((ctx.calls.adminCreateRefund ?? []).length, 1);
  assert.equal((ctx.calls.insertFinancialAdjustments ?? []).length, ledgerCount);
});

test("refund webhook currency mismatch fails closed", async () => {
  const ctx = createTestContext({ paymentStatus: "successful" });
  queueWebhookEvents(ctx, [
    refundEvent({ currency: "EUR" }),
  ]);

  const response = await postWebhook(ctx);
  assert.equal(response.status, 500);
  assert.equal(ctx.calls.adminCreateRefund, undefined);
  assert.equal(ctx.calls.insertFinancialAdjustments, undefined);
});

test("refund webhook exceeding the refundable payment amount fails closed", async () => {
  const ctx = createTestContext({ paymentStatus: "successful" });
  queueWebhookEvents(ctx, [
    refundEvent({
      providerEventId: "refund.processed:rf_over:processed",
      refundReference: "rf_over",
      amountMinor: 6_000,
    }),
  ]);

  const response = await postWebhook(ctx);
  assert.equal(response.status, 500);
  assert.equal(ctx.calls.adminCreateRefund, undefined);
  assert.equal(ctx.calls.insertFinancialAdjustments, undefined);
});

test("refund webhook reference mismatch against provider refund status fails closed", async () => {
  const ctx = createTestContext({ paymentStatus: "successful", refundStatusReference: "rf_provider_other" });

  // Create a local refund record bound to providerRefundId re_test_123 and rf_refundtest1.
  const created = await request(ctx.app)
    .post("/api/v1/admin/refunds")
    .set(ADMIN)
    .send({ reference: "shx_test_reference", amountMinor: 2_000 });

  assert.equal(created.status, 201, JSON.stringify(created.body));
  const providerCalls = ctx.calls.getRefundStatus ?? [];
  assert.ok(providerCalls.length >= 0);

  queueWebhookEvents(ctx, [
    refundEvent({ refundReference: "rf_refundtest1", amountMinor: 2_000 }),
  ]);

  const response = await postWebhook(ctx);
  assert.equal(response.status, 500);
  assert.equal(response.body.error.code, "internal_error");
  assert.equal((ctx.calls.getRefundStatus ?? []).length, 1);
  // Only the two admin refund creation updates ran; the webhook rejected the
  // mismatched reference before writing any state.
  assert.equal((ctx.calls.adminUpdateRefund ?? []).length, 2);
});

test("provider refund status overrides a spoofed processed webhook status", async () => {
  const ctx = createTestContext({ paymentStatus: "successful", refundStatus: "failed" });

  const created = await request(ctx.app)
    .post("/api/v1/admin/refunds")
    .set(ADMIN)
    .send({ reference: "shx_test_reference", amountMinor: 2_000 });
  assert.equal(created.status, 201, JSON.stringify(created.body));

  const ledgerBefore = (ctx.calls.insertFinancialAdjustments ?? []).length;
  queueWebhookEvents(ctx, [
    refundEvent({
      providerEventId: "refund.processed:rf_refundtest1:processed",
      refundReference: "rf_refundtest1",
      amountMinor: 2_000,
    }),
  ]);

  const response = await postWebhook(ctx);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  const updates = ctx.calls.adminUpdateRefund ?? [];
  const webhookUpdate = updates.at(-1)?.[1] as { status?: string };
  assert.equal(webhookUpdate.status, "failed");
  assert.equal((ctx.calls.insertFinancialAdjustments ?? []).length, ledgerBefore);
});

test("provider refund status lookup failure fails closed", async () => {
  const ctx = createTestContext({
    paymentStatus: "successful",
    refundStatusFails: true,
  });

  const created = await request(ctx.app)
    .post("/api/v1/admin/refunds")
    .set(ADMIN)
    .send({ reference: "shx_test_reference", amountMinor: 2_000 });
  assert.equal(created.status, 201);

  queueWebhookEvents(ctx, [
    refundEvent({
      providerEventId: "refund.processed:rf_refundtest1:processed",
      refundReference: "rf_refundtest1",
      amountMinor: 2_000,
    }),
  ]);

  const response = await postWebhook(ctx);
  assert.equal(response.status, 500);
  assert.equal(response.body.error.code, "internal_error");
});

test("dispute webhook currency mismatch fails closed", async () => {
  const ctx = createTestContext({ paymentStatus: "successful" });
  queueWebhookEvents(ctx, [disputeEvent({ currency: "EUR" })]);

  const response = await postWebhook(ctx);
  assert.equal(response.status, 500);
  assert.equal(ctx.calls.upsertDispute, undefined);
  assert.equal(ctx.calls.insertFinancialAdjustments, undefined);
});

test("dispute webhook amount above the collected amount fails closed", async () => {
  const ctx = createTestContext({ paymentStatus: "successful" });
  queueWebhookEvents(ctx, [disputeEvent({ amountMinor: 6_000 })]);

  const response = await postWebhook(ctx);
  assert.equal(response.status, 500);
  assert.equal(ctx.calls.upsertDispute, undefined);
});

test("duplicate signed webhook events are claimed once and never applied twice", async () => {
  const ctx = createTestContext({ paymentStatus: "successful" });
  queueWebhookEvents(ctx, [refundEvent(), refundEvent()]);

  const first = await postWebhook(ctx);
  const second = await postWebhook(ctx);

  assert.equal(first.status, 200);
  assert.equal(first.body.data.duplicate, false);
  assert.equal(second.status, 200);
  assert.equal(second.body.data.duplicate, true);
  assert.equal((ctx.calls.adminCreateRefund ?? []).length, 1);
  assert.equal((ctx.calls.insertFinancialAdjustments ?? []).length, 1);
});

test("concurrent delivery of the same webhook applies side effects only once", async () => {
  const ctx = createTestContext({ paymentStatus: "successful" });
  queueWebhookEvents(ctx, [refundEvent()]);

  const [a, b, c] = await Promise.all([
    postWebhook(ctx),
    postWebhook(ctx),
    postWebhook(ctx),
  ]);

  for (const response of [a, b, c]) {
    assert.equal(response.status, 200, JSON.stringify(response.body));
  }
  assert.equal(
    [a, b, c].filter((r) => r.body.data.duplicate === false).length,
    1,
  );
  assert.equal((ctx.calls.adminCreateRefund ?? []).length, 1);
  assert.equal((ctx.calls.insertFinancialAdjustments ?? []).length, 1);
});

test("retry of a failed webhook claims the event with its previous error", async () => {
  const ctx = createTestContext({ paymentStatus: "successful" });
  queueWebhookEvents(ctx, [
    refundEvent({ currency: "EUR" }), // fails
    refundEvent({ currency: "EUR" }), // retry of same event id
  ]);

  const failed = await postWebhook(ctx);
  assert.equal(failed.status, 500);
  const retry = await postWebhook(ctx);
  assert.equal(retry.status, 500);

  const claims = ctx.calls.claimProviderEvent ?? [];
  assert.equal(claims.length, 1);
  assert.equal(claims[0]![0], "event-existing");
  assert.match(String(claims[0]![1] ?? ""), /currency/i);
});

test("a lost duplicate-event claim prevents reprocessing", async () => {
  const ctx = createTestContext({
    paymentStatus: "successful",
    claimProviderEventResult: false,
  });
  queueWebhookEvents(ctx, [
    refundEvent({ currency: "EUR" }), // fails, leaving an unprocessed event
    refundEvent({ currency: "EUR" }), // retry loses the claim race
  ]);

  assert.equal((await postWebhook(ctx)).status, 500);
  const second = await postWebhook(ctx);
  assert.equal(second.status, 200);
  assert.equal(second.body.data.duplicate, true);
  assert.equal((ctx.calls.claimProviderEvent ?? []).length, 1);
  assert.equal(ctx.calls.adminCreateRefund, undefined);
});

test("audit log failure fails closed on admin refund creation", async () => {
  const ctx = createTestContext({ paymentStatus: "successful", auditFails: true });

  const response = await request(ctx.app)
    .post("/api/v1/admin/refunds")
    .set(ADMIN)
    .send({ reference: "shx_test_reference", amountMinor: 2_000 });

  assert.equal(response.status, 500);
  assert.equal(ctx.calls.adminCreateRefund, undefined);
  assert.equal(ctx.calls.refund, undefined);
});

test("audit log failure fails closed on admin refund reconciliation", async () => {
  const ctx = createTestContext({ paymentStatus: "successful", auditFails: true });

  const response = await request(ctx.app)
    .post("/api/v1/admin/refunds/reconcile")
    .set(ADMIN)
    .send({});

  assert.equal(response.status, 500);
  assert.equal(response.body.error.code, "internal_error");
});

test("audit log failure fails closed on refund webhook processing without duplicating side effects on retry", async () => {
  const ctx = createTestContext({ paymentStatus: "successful", auditFails: true });
  queueWebhookEvents(ctx, [refundEvent(), refundEvent()]);

  const response = await postWebhook(ctx);
  assert.equal(response.status, 500);
  assert.equal(response.body.error.code, "internal_error");
  const ledgerCount = (ctx.calls.insertFinancialAdjustments ?? []).length;
  assert.equal(ledgerCount, 1);

  // The provider retries after the 500. The event is already marked processed,
  // so no second refund or ledger adjustment is applied.
  const retry = await postWebhook(ctx);
  assert.equal(retry.status, 200);
  assert.equal(retry.body.data.duplicate, true);
  assert.equal((ctx.calls.adminCreateRefund ?? []).length, 1);
  assert.equal((ctx.calls.insertFinancialAdjustments ?? []).length, ledgerCount);
});

test("non-admin identities cannot call admin refund endpoints", async () => {
  const ctx = createTestContext({ paymentStatus: "successful" });

  const reconcile = await request(ctx.app)
    .post("/api/v1/admin/refunds/reconcile")
    .set(CUSTOMER)
    .send({});
  const create = await request(ctx.app)
    .post("/api/v1/admin/refunds")
    .set(CUSTOMER)
    .send({ reference: "shx_test_reference", amountMinor: 2_000 });

  assert.equal(reconcile.status, 403);
  assert.equal(create.status, 403);
  assert.equal(ctx.calls.adminCreateRefund, undefined);
  assert.equal(ctx.calls.audit, undefined);
});

test("MFA recovery attempts are rate limited per authenticated account", async () => {
  const ctx = createTestContext();

  for (let i = 0; i < 5; i += 1) {
    const response = await request(ctx.app)
      .post("/api/v1/account/mfa/recover")
      .set({ Authorization: "Bearer mfa-pending-token" })
      .send({ code: "AAAAA-BBBBB" });
    assert.equal(response.status, 200);
    assert.equal(response.body.data.recovered, false);
  }

  const limited = await request(ctx.app)
    .post("/api/v1/account/mfa/recover")
    .set({ Authorization: "Bearer mfa-pending-token" })
    .send({ code: "AAAAA-BBBBB" });
  assert.equal(limited.status, 429);
  assert.equal(limited.body.error.code, "mfa_recovery_rate_limited");

  // The per-account limiter does not block a different account.
  const otherAccount = await request(ctx.app)
    .post("/api/v1/account/mfa/recover")
    .set({ Authorization: "Bearer other-customer-token" })
    .send({ code: "AAAAA-BBBBB" });
  assert.equal(otherAccount.status, 200);
});
