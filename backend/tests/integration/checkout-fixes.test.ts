import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const customerHeaders = { Authorization: "Bearer customer-token" };
const adminHeaders = { Authorization: "Bearer admin-token" };

function checkoutBody(quoteId: string) {
  return {
    name: "Guest Buyer",
    email: "guest@example.com",
    currency: "NGN",
    fxQuoteId: quoteId,
  };
}

test("a webhook that fails transiently is reprocessed on retry, not dropped", async () => {
  const context = createTestContext({ verifyPaymentFailures: 1 });

  const first = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "probe" });
  assert.equal(first.status, 502);
  assert.equal(context.calls.createCommission, undefined);

  // Paystack-style redelivery of the same event: must be reprocessed.
  const retry = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "probe" });
  assert.equal(retry.status, 200);
  assert.equal(retry.body.data.duplicate, false);
  assert.equal(retry.body.data.paymentStatus, "successful");

  // Commission accrued exactly once, at the settings rate (250 bps),
  // and the merchant settlement share (gross - commission) recorded.
  assert.equal(context.calls.createCommission?.length, 1);
  const commission = context.calls.createCommission![0]![0] as {
    rateBps: number;
    amountMinor: number;
  };
  assert.equal(commission.rateBps, 250);
  assert.equal(commission.amountMinor, 125);

  const settlements = context.calls.recordSettlementForPayment as unknown[][];
  assert.equal(settlements?.length, 1);
  const settlement = settlements![0]![0] as {
    amountMinor: number;
    commissionBps: number;
  };
  assert.equal(settlement.amountMinor, 5000 - 125);
  assert.equal(settlement.commissionBps, 250);

  // A third delivery is a true duplicate: acknowledged, no re-accrual.
  const third = await request(context.app)
    .post("/api/v1/webhooks/payments/stripe")
    .send({ event: "probe" });
  assert.equal(third.status, 200);
  assert.equal(third.body.data.duplicate, true);
  assert.equal(context.calls.createCommission?.length, 1);
  assert.equal(
    (context.calls.recordSettlementForPayment as unknown[][])?.length,
    1,
  );
});

test("public link reports payout readiness for Paystack merchants", async () => {
  const without = createTestContext({ providerName: "paystack" });
  const blocked = await request(without.app).get(
    "/api/v1/public/payment-links/lnk_test",
  );
  assert.equal(blocked.status, 200);
  assert.equal(blocked.body.data.providerConfigured, true);
  assert.equal(blocked.body.data.payoutReady, false);
  assert.equal(blocked.body.data.checkoutAvailable, false);

  const withAccount = createTestContext({
    providerName: "paystack",
    payoutSubaccountCode: "ACCT_test_1",
  });
  const ready = await request(withAccount.app).get(
    "/api/v1/public/payment-links/lnk_test",
  );
  assert.equal(ready.status, 200);
  assert.equal(ready.body.data.payoutReady, true);
  assert.equal(ready.body.data.checkoutAvailable, true);
});

test("missing callback URL fails checkout before any payment record is created", async () => {
  const context = createTestContext({
    providerName: "paystack",
    payoutSubaccountCode: "ACCT_test_1",
    noSuccessUrl: true,
  });
  const quoteId = [...context.quotes.keys()][0]!;

  const response = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-no-callback-1")
    .send(checkoutBody(quoteId));

  assert.equal(response.status, 503);
  assert.equal(response.body.error.code, "payment_provider_unconfigured");
  assert.equal(context.calls.createPayment, undefined);
});

test("payout-account creation is automatic, uses the ledger commission rate, and is idempotent", async () => {
  const context = createTestContext();

  const first = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({ bankName: "Test Bank", accountNumber: "0123456789" });
  assert.equal(first.status, 200);
  assert.equal(first.body.data.hasAccount, true);
  // Customer-facing payload never exposes the subaccount code.
  assert.equal(first.body.data.payout.subaccountCode, undefined);

  const creations = context.calls.createPaystackSubaccount as unknown[][];
  assert.equal(creations?.length, 1);
  // percentage_charge derives from the settings commission rate (250 bps).
  assert.equal(creations![0]![4], 2.5);
  assert.equal(creations![0]![2], "Test Merchant");

  // Re-saving must not create a second provider subaccount.
  const second = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({ bankName: "Test Bank", accountNumber: "0123456789" });
  assert.equal(second.status, 200);
  assert.equal(
    (context.calls.createPaystackSubaccount as unknown[][])?.length,
    1,
  );
});

test("an existing subaccount is updated, never duplicated, and only after confirmation", async () => {
  const context = createTestContext({ payoutSubaccountCode: "ACCT_existing" });

  const unconfirmed = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({ bankName: "Other Bank", accountNumber: "9999999999" });

  assert.equal(unconfirmed.status, 409);
  assert.equal(unconfirmed.body.error.code, "confirmation_required");
  assert.equal(context.calls.createPaystackSubaccount, undefined);
  assert.equal(context.calls.updatePaystackSubaccount, undefined);

  const response = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({
      bankName: "Other Bank",
      accountNumber: "9999999999",
      confirmChange: true,
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.hasAccount, true);
  // A real update is reported as one, not as "already connected".
  assert.equal(response.body.data.updated, true);
  assert.equal(context.calls.createPaystackSubaccount, undefined);
  assert.equal((context.calls.updatePaystackSubaccount as unknown[][])?.length, 1);
});

test("submitting the already saved bank details reports no change and calls no provider", async () => {
  const context = createTestContext({ payoutSubaccountCode: "ACCT_existing" });

  const response = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({
      bankName: "Test Bank",
      accountNumber: "12340000",
      confirmChange: true,
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.unchanged, true);
  assert.equal(context.calls.updatePaystackSubaccount, undefined);
  assert.equal(context.calls.createPaystackSubaccount, undefined);
  assert.equal(context.calls.upsertPayoutAccount, undefined);
});

test("a settlement update that the provider cannot verify leaves the saved account unchanged", async () => {
  const context = createTestContext({
    payoutSubaccountCode: "ACCT_existing",
    subaccountUpdateFails: true,
  });

  const response = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({
      bankName: "Other Bank",
      accountNumber: "9999999999",
      confirmChange: true,
    });

  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, "settlement_update_failed");
  assert.equal(context.calls.upsertPayoutAccount, undefined);
  assert.equal(context.calls.createPaystackSubaccount, undefined);
});

test("a local save failure after Paystack confirmed the change is reported, not hidden", async () => {
  const context = createTestContext({
    payoutSubaccountCode: "ACCT_existing",
    payoutSaveFails: true,
  });

  const response = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({
      bankName: "Other Bank",
      accountNumber: "9999999999",
      confirmChange: true,
    });

  assert.equal(response.status, 500);
  assert.equal(response.body.error.code, "settlement_update_partial");
  // The provider was updated once, and the operator can see both attempts.
  assert.equal((context.calls.updatePaystackSubaccount as unknown[][])?.length, 1);
  const auditActions = (context.calls.audit as unknown[][]).map(
    (call) => (call[0] as { action: string }).action,
  );
  assert.ok(auditActions.includes("account.payout-account.update_requested"));
  assert.ok(
    auditActions.includes("account.payout-account.update_failed_after_provider"),
  );
});

test("admin refunds enforce the cumulative cap and update payment status", async () => {
  const context = createTestContext({ paymentStatus: "successful" });

  const first = await request(context.app)
    .post("/api/v1/admin/refunds")
    .set(adminHeaders)
    .send({ reference: "shx_test_reference", amountMinor: 3000 });
  assert.equal(first.status, 201);
  assert.equal(first.body.data.providerStatus, "succeeded");

  // 3000 already refunded of 5000: another 3000 exceeds the cap.
  const tooMuch = await request(context.app)
    .post("/api/v1/admin/refunds")
    .set(adminHeaders)
    .send({ reference: "shx_test_reference", amountMinor: 3000 });
  assert.equal(tooMuch.status, 400);
  assert.equal(tooMuch.body.error.code, "validation_error");

  const rest = await request(context.app)
    .post("/api/v1/admin/refunds")
    .set(adminHeaders)
    .send({ reference: "shx_test_reference", amountMinor: 2000 });
  assert.equal(rest.status, 201);

  // Payment status transitions recorded were partial, then full.
  const marked = context.calls.markPaymentVerified as unknown[][];
  const statuses = marked.map(
    (call) => (call[0] as { status: string }).status,
  );
  assert.deepEqual(statuses, ["partially_refunded", "refunded"]);

  // Refund records were created pending-first and then completed. The row is
  // also stamped with the deterministic provider reference before the API call.
  const updates = context.calls.adminUpdateRefund as unknown[][];
  assert.ok(updates?.length >= 2);
  const statusUpdate = updates.find(
    (call) => (call[1] as { status?: string }).status === "succeeded",
  );
  assert.ok(statusUpdate);
});
