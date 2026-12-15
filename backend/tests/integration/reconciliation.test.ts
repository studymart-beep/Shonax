import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const adminHeaders = { Authorization: "Bearer admin-token" };
const customerHeaders = { Authorization: "Bearer customer-token" };

function verified(overrides: Record<string, unknown>) {
  return {
    providerPaymentId: "pi_test_123",
    status: "successful" as const,
    providerStatus: "succeeded",
    amountMinor: 5000,
    currency: "USD",
    ...overrides,
  };
}

async function getPdf(app: ReturnType<typeof createTestContext>["app"], reference: string) {
  return request(app)
    .get(`/api/v1/public/payments/${reference}/receipt.pdf`)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => callback(null, Buffer.concat(chunks)));
    });
}

test("callback verification records success once, with settlement and buyer notification queued", async () => {
  const context = createTestContext({ emailConfigured: true });

  const response = await request(context.app)
    .post("/api/v1/public/payments/shx_test_reference/verify")
    .send({});

  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, "successful");
  assert.equal(context.calls.createCommission?.length, 1);
  assert.equal(
    (context.calls.recordSettlementForPayment as unknown[][])?.length,
    1,
  );

  const recipients = context.deliveries.map((d) => d.recipient);
  // Owner notification email + buyer confirmation email both queued.
  assert.ok(recipients.includes("customer@example.com"));
  assert.ok(recipients.includes("buyer@example.com"));

  // The buyer's email opens the buyer payment result/receipt page, never the
  // merchant notification centre.
  const buyerMail = context.emailProvider.sent.find(
    (message) => message.to === "buyer@example.com",
  );
  assert.ok(buyerMail);
  assert.match(String(buyerMail!.text), /\/pay\/result\?reference=shx_test_reference/);
  assert.ok(!String(buyerMail!.text).includes("/dashboard/notifications"));
});

test("callback before webhook: webhook re-delivery does not duplicate commission or settlement", async () => {
  const context = createTestContext();

  const callback = await request(context.app)
    .post("/api/v1/public/payments/shx_test_reference/verify")
    .send({});
  assert.equal(callback.status, 200);
  assert.equal(callback.body.data.status, "successful");

  const webhook = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "probe" });
  assert.equal(webhook.status, 200);

  assert.equal(context.calls.createCommission?.length, 1);
  assert.equal(
    (context.calls.recordSettlementForPayment as unknown[][])?.length,
    1,
  );
});

test("webhook before callback: callback verification does not duplicate accruals", async () => {
  const context = createTestContext();

  const webhook = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "probe" });
  assert.equal(webhook.status, 200);
  assert.equal(webhook.body.data.paymentStatus, "successful");

  const callback = await request(context.app)
    .post("/api/v1/public/payments/shx_test_reference/verify")
    .send({});
  assert.equal(callback.status, 200);
  assert.equal(callback.body.data.status, "successful");

  assert.equal(context.calls.createCommission?.length, 1);
  assert.equal(
    (context.calls.recordSettlementForPayment as unknown[][])?.length,
    1,
  );
});

test("failed, abandoned, reversed and ongoing verified statuses map correctly without accrual", async () => {
  const cases: Array<{ verifiedStatus: string; providerStatus: string; expected: string }> = [
    { verifiedStatus: "failed", providerStatus: "failed", expected: "failed" },
    { verifiedStatus: "cancelled", providerStatus: "abandoned", expected: "cancelled" },
    { verifiedStatus: "refunded", providerStatus: "reversed", expected: "refunded" },
    { verifiedStatus: "processing", providerStatus: "ongoing", expected: "processing" },
    { verifiedStatus: "pending", providerStatus: "pending", expected: "pending" },
  ];

  for (const scenario of cases) {
    const context = createTestContext({
      verifiedPayment: verified({
        status: scenario.verifiedStatus,
        providerStatus: scenario.providerStatus,
      }) as never,
    });
    const response = await request(context.app)
      .post("/api/v1/public/payments/shx_test_reference/verify")
      .send({});
    assert.equal(response.status, 200, scenario.expected);
    assert.equal(response.body.data.status, scenario.expected);
    assert.equal(context.calls.createCommission, undefined, scenario.expected);
  }
});

test("a fee-inclusive customer charge verifies against requested_amount and records fee evidence separately", async () => {
  const context = createTestContext({
    verifiedPayment: verified({
      // Customer paid the merchant amount plus Paystack's fee.
      amountMinor: 5_230,
      requestedAmountMinor: 5_000,
      chargedAmountMinor: 5_230,
      feeMinor: 230,
    }) as never,
  });

  const response = await request(context.app)
    .post("/api/v1/public/payments/shx_test_reference/verify")
    .send({});

  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.data.status, "successful");

  // Commission and settlement use the merchant amount (5000), never the
  // fee-inclusive 5230. The test settings use 250 bps.
  const commission = (context.calls.createCommission as unknown[][])[0]![0] as {
    amountMinor: number;
  };
  assert.equal(commission.amountMinor, 125);
  const settlement = (
    context.calls.recordSettlementForPayment as unknown[][]
  )[0]![0] as { amountMinor: number };
  assert.equal(settlement.amountMinor, 4_875);

  // The actual fee and charged total are stored as evidence, separately.
  const fee = (context.calls.recordProviderFee as unknown[][])[0]![0] as {
    providerFeeMinor: number;
    providerChargedMinor: number;
  };
  assert.equal(fee.providerFeeMinor, 230);
  assert.equal(fee.providerChargedMinor, 5_230);

  // The customer paid the fee, so it is not booked against the platform.
  const adjustments = (context.calls.insertFinancialAdjustments ?? [])
    .flat(2) as Array<{ adjustmentKey: string }>;
  assert.equal(
    adjustments.some((entry) => entry.adjustmentKey.startsWith("fee-not-passed")),
    false,
  );
});

test("a fee deducted instead of passed to the customer is recorded as a platform debit", async () => {
  const context = createTestContext({
    verifiedPayment: verified({
      amountMinor: 5_000,
      requestedAmountMinor: 5_000,
      chargedAmountMinor: 5_000,
      feeMinor: 75,
    }) as never,
  });

  const response = await request(context.app)
    .post("/api/v1/public/payments/shx_test_reference/verify")
    .send({});

  assert.equal(response.status, 200);
  const adjustments = (context.calls.insertFinancialAdjustments ?? [])
    .flat(2) as Array<{ adjustmentKey: string; party: string; amountMinor: number }>;
  const entry = adjustments.find((item) =>
    item.adjustmentKey.startsWith("fee-not-passed"),
  );
  assert.ok(entry);
  assert.equal(entry!.party, "platform");
  assert.equal(entry!.amountMinor, -75);
  // Commission is still the full 1% of the merchant amount.
  const commission = (context.calls.createCommission as unknown[][])[0]![0] as {
    amountMinor: number;
  };
  assert.equal(commission.amountMinor, 125);
});

test("a requested_amount that differs from the stored merchant amount is still rejected", async () => {
  const context = createTestContext({
    verifiedPayment: verified({
      amountMinor: 5_230,
      requestedAmountMinor: 4_000,
      chargedAmountMinor: 5_230,
      feeMinor: 230,
    }) as never,
  });

  const response = await request(context.app)
    .post("/api/v1/public/payments/shx_test_reference/verify")
    .send({});

  assert.equal(response.status, 409);
  assert.equal(context.calls.createCommission, undefined);
});

test("wrong currency and wrong reference are rejected and never marked successful", async () => {
  const wrongCurrency = createTestContext({
    verifiedPayment: verified({ currency: "EUR" }) as never,
  });
  const currencyResponse = await request(wrongCurrency.app)
    .post("/api/v1/public/payments/shx_test_reference/verify")
    .send({});
  assert.equal(currencyResponse.status, 409);
  assert.equal(wrongCurrency.calls.createCommission, undefined);

  const wrongReference = createTestContext({
    verifiedPayment: verified({ providerReference: "shx_someone_else" }) as never,
  });
  const referenceResponse = await request(wrongReference.app)
    .post("/api/v1/public/payments/shx_test_reference/verify")
    .send({});
  assert.equal(referenceResponse.status, 409);
  assert.equal(wrongReference.calls.createCommission, undefined);

  const marked = wrongReference.calls.markPaymentVerified as unknown[][];
  assert.equal(
    (marked[0]![0] as { status: string }).status,
    "failed",
  );
});

test("pending-payment sweep reconciles a stuck successful payment exactly once", async () => {
  const context = createTestContext();
  const service = context.services.paymentService;
  assert.ok(service);

  const changed = await service.reconcilePendingPayments();
  assert.equal(changed, 1);
  assert.equal(context.calls.createCommission?.length, 1);

  // Second sweep: provider still says successful; accrual stays deduped.
  await service.reconcilePendingPayments();
  assert.equal(context.calls.createCommission?.length, 1);
  assert.equal(
    (context.calls.recordSettlementForPayment as unknown[][])?.length,
    1,
  );
});

test("admin reconcile endpoint verifies by reference and is admin-only", async () => {
  const context = createTestContext();

  const forbidden = await request(context.app)
    .post("/api/v1/admin/payments/shx_test_reference/reconcile")
    .set(customerHeaders)
    .send({});
  assert.equal(forbidden.status, 403);

  const missing = await request(context.app)
    .post("/api/v1/admin/payments/shx_does_not_exist/reconcile")
    .set(adminHeaders)
    .send({});
  assert.equal(missing.status, 404);

  const response = await request(context.app)
    .post("/api/v1/admin/payments/shx_test_reference/reconcile")
    .set(adminHeaders)
    .send({});
  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, "successful");
  assert.equal(response.body.data.businessName, "Test Business");
  assert.equal(context.calls.createCommission?.length, 1);
});

test("paid receipt PDF is generated from the verified record for successful payments", async () => {
  const context = createTestContext({ paymentStatus: "successful" });
  const response = await getPdf(context.app, "shx_test_reference");

  assert.equal(response.status, 200);
  assert.match(String(response.headers["content-type"]), /application\/pdf/);
  const body = (response.body as Buffer).toString("latin1");
  assert.ok(body.startsWith("%PDF-"));
  assert.ok(body.endsWith("%%EOF\n"));
  assert.match(body, /PAYMENT RECEIPT/);
  assert.match(body, /shx_test_reference/);
  assert.match(body, /USD 50\.00/);
  assert.match(body, /Test Business/);
  assert.match(body, /SUCCESSFUL/);
});

test("failed and cancelled outcomes produce clearly marked confirmation documents, not paid receipts", async () => {
  const failed = createTestContext({ paymentStatus: "failed" });
  const failedPdf = await getPdf(failed.app, "shx_test_reference");
  assert.equal(failedPdf.status, 200);
  const failedBody = (failedPdf.body as Buffer).toString("latin1");
  assert.match(failedBody, /FAILED TRANSACTION CONFIRMATION/);
  assert.ok(!failedBody.includes("PAYMENT RECEIPT\n"));

  const cancelled = createTestContext({ paymentStatus: "cancelled" });
  const cancelledPdf = await getPdf(cancelled.app, "shx_test_reference");
  assert.equal(cancelledPdf.status, 200);
  const cancelledBody = (cancelledPdf.body as Buffer).toString("latin1");
  assert.match(cancelledBody, /CANCELLED PAYMENT CONFIRMATION/);
  assert.ok(!cancelledBody.includes("PAYMENT RECEIPT\n"));
});

test("no document is issued for pending payments or unknown references", async () => {
  const pending = createTestContext();
  const pendingPdf = await getPdf(pending.app, "shx_test_reference");
  assert.equal(pendingPdf.status, 409);

  const unknown = await getPdf(pending.app, "shx_unknown_reference");
  assert.equal(unknown.status, 404);
});
