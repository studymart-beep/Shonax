import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const privateHeaders = (token = "customer-token") => ({
  Authorization: `Bearer ${token}`,
});

test("liveness endpoint responds without authentication", async () => {
  const { app } = createTestContext();
  const response = await request(app).get("/health");
  assert.equal(response.status, 200);
  assert.equal(response.body.status, "ok");
  assert.ok(response.headers["x-request-id"]);
});

test("private APIs reject missing and invalid access tokens", async () => {
  const { app } = createTestContext();

  const missing = await request(app).get("/api/v1/transactions");
  assert.equal(missing.status, 401);
  assert.equal(missing.body.error.code, "unauthorized");

  const invalid = await request(app)
    .get("/api/v1/transactions")
    .set("Authorization", "Bearer nope");
  assert.equal(invalid.status, 401);
});

test("unverified email sessions cannot use private APIs", async () => {
  const { app } = createTestContext();
  const response = await request(app)
    .get("/api/v1/transactions")
    .set(privateHeaders("unverified-token"));
  assert.equal(response.status, 403);
  assert.equal(response.body.error.code, "email_not_verified");
});

test("customer requests are scoped to the authenticated user id", async () => {
  const { app, calls, identities } = createTestContext();

  const first = await request(app)
    .get("/api/v1/transactions")
    .set(privateHeaders("customer-token"));
  assert.equal(first.status, 200);

  const second = await request(app)
    .get("/api/v1/transactions")
    .set(privateHeaders("other-customer-token"));
  assert.equal(second.status, 200);

  assert.deepEqual(calls.listTransactions?.[0]?.[0], identities["customer-token"]!.id);
  assert.deepEqual(
    calls.listTransactions?.[1]?.[0],
    identities["other-customer-token"]!.id,
  );
});

test("customers cannot access admin APIs", async () => {
  const { app } = createTestContext();
  const response = await request(app)
    .get("/api/v1/admin/overview")
    .set(privateHeaders("customer-token"));
  assert.equal(response.status, 403);
  assert.equal(response.body.error.code, "forbidden");
});

test("administrators can access admin APIs using the trusted role", async () => {
  const { app } = createTestContext();
  const response = await request(app)
    .get("/api/v1/admin/overview")
    .set(privateHeaders("admin-token"));
  assert.equal(response.status, 200);
  assert.equal(response.body.data.provider.name, "stripe");
  assert.equal(response.body.data.provider.configured, true);
});

test("unapproved browser origins are rejected by CORS", async () => {
  const { app } = createTestContext();
  const response = await request(app)
    .get("/api/v1/health")
    .set("Origin", "https://attacker.example");
  assert.equal(response.status, 403);
  assert.equal(response.body.error.code, "cors_rejected");
});

test("invalid webhook signatures are rejected", async () => {
  const { app } = createTestContext({ requireSignature: "valid-signature" });
  const response = await request(app)
    .post("/api/v1/webhooks/payments/stripe")
    .set("Content-Type", "application/json")
    .set("x-test-signature", "wrong")
    .send({ id: "evt_test_1", type: "payment_intent.succeeded" });

  assert.equal(response.status, 401);
  assert.equal(response.body.error.code, "invalid_webhook_signature");
});

test("duplicate signed webhook events cannot create duplicate payments", async () => {
  const { app, calls } = createTestContext({ requireSignature: "valid-signature" });

  const first = await request(app)
    .post("/api/v1/webhooks/payments/stripe")
    .set("Content-Type", "application/json")
    .set("x-test-signature", "valid-signature")
    .send({ id: "evt_test_1", type: "payment_intent.succeeded" });

  const second = await request(app)
    .post("/api/v1/webhooks/payments/stripe")
    .set("Content-Type", "application/json")
    .set("x-test-signature", "valid-signature")
    .send({ id: "evt_test_1", type: "payment_intent.succeeded" });

  assert.equal(first.status, 200);
  assert.equal(first.body.data.duplicate, false);
  assert.equal(second.status, 200);
  assert.equal(second.body.data.duplicate, true);

  assert.equal(calls.markPaymentVerified?.length, 1);
  assert.equal(calls.createCommission?.length, 1);
});

test("a verified amount mismatch is not recorded as success", async () => {
  const { app, calls } = createTestContext({
    requireSignature: "valid-signature",
    verifiedPayment: {
      providerPaymentId: "pi_test_123",
      status: "successful",
      providerStatus: "succeeded",
      amountMinor: 4999,
      currency: "USD",
    },
  });

  const response = await request(app)
    .post("/api/v1/webhooks/payments/stripe")
    .set("Content-Type", "application/json")
    .set("x-test-signature", "valid-signature")
    .send({ id: "evt_test_1", type: "payment_intent.succeeded" });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.paymentStatus, "failed");

  const update = calls.markPaymentVerified?.[0]?.[0] as {
    status: string;
    providerStatus: string;
  };
  assert.equal(update.status, "failed");
  assert.equal(update.providerStatus, "amount_currency_or_reference_mismatch");
  assert.equal(calls.createCommission, undefined);
});

test("guest checkout fails closed when no provider is configured", async () => {
  const { app, quotes } = createTestContext({ providerConfigured: false });
  const quoteId = [...quotes.keys()][0]!;
  const response = await request(app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-idem-123")
    .send({
      name: "Guest",
      email: "guest@example.com",
      currency: "USD",
      fxQuoteId: quoteId,
    });

  assert.equal(response.status, 503);
  assert.equal(response.body.error.code, "payment_provider_unconfigured");
});

test("guest checkout requires an idempotency key", async () => {
  const { app, quotes } = createTestContext();
  const quoteId = [...quotes.keys()][0]!;
  const response = await request(app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .send({
      name: "Guest",
      email: "guest@example.com",
      currency: "USD",
      fxQuoteId: quoteId,
    });

  assert.equal(response.status, 400);
  assert.match(response.body.error.message, /Idempotency-Key/);
});

test("there is no browser route that declares a transaction successful", async () => {
  const { app } = createTestContext();
  const response = await request(app)
    .patch("/api/v1/transactions/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa")
    .set(privateHeaders("customer-token"))
    .send({ status: "successful" });

  assert.equal(response.status, 404);
});

test("payment link overview returns every detail panel in one authenticated request", async () => {
  const { app, link } = createTestContext();
  const response = await request(app)
    .get(`/api/v1/payment-links/${link.id}/overview`)
    .set(privateHeaders());

  assert.equal(response.status, 200);
  assert.equal(response.body.data.link.id, link.id);
  assert.equal(response.body.data.stats.paymentLinkId, link.id);
  assert.deepEqual(response.body.data.payments, []);
  assert.equal(response.body.data.paymentsTotal, 0);
  assert.deepEqual(response.body.data.audit, []);
  assert.deepEqual(response.body.data.submissions, []);
});

test("payment link overview is scoped to the owning merchant", async () => {
  const { app, link } = createTestContext();
  const response = await request(app)
    .get(`/api/v1/payment-links/${link.id}/overview`)
    .set(privateHeaders("other-customer-token"));

  assert.equal(response.status, 404);
  assert.equal(response.body.error.code, "not_found");
});

test("dashboard summary reads only the aggregate summary", async () => {
  const { app } = createTestContext();
  const response = await request(app)
    .get("/api/v1/dashboard/summary")
    .set(privateHeaders());

  assert.equal(response.status, 200);
  assert.equal(response.body.data.currency, "USD");
  assert.equal(response.body.data.activeLinkCount, 0);
});

test("the merchant report summary never returns the SHONAX commission", async () => {
  const context = createTestContext();
  const response = await request(context.app)
    .get("/api/v1/reports/summary?from=2026-01-01T00:00:00.000Z&to=2026-01-31T23:59:59.999Z")
    .set(privateHeaders());

  assert.equal(response.status, 200);
  assert.equal(response.body.data.commissionMinor, undefined);
  // The rest of the merchant summary is intact.
  assert.equal(response.body.data.grossMinor, 5_000);
  assert.equal(response.body.data.netMinor, 4_950);
});

test("the account CSV export has no commission column or figure", async () => {
  const context = createTestContext();
  const response = await request(context.app)
    .get("/api/v1/reports/export.csv?from=2026-01-01T00:00:00.000Z&to=2026-01-31T23:59:59.999Z")
    .set(privateHeaders());

  assert.equal(response.status, 200);
  assert.match(String(response.headers["content-type"]), /text\/csv/);
  const csv = response.text;
  assert.match(csv, /"reference"/);
  assert.doesNotMatch(csv, /commission/i);
  // Merely an export of merchant payment records, not SHONAX revenue.
  assert.doesNotMatch(csv, /platform_commissions/);
});
