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

test("admin session identity comes from the trusted backend role", async () => {
  const { app } = createTestContext();

  const admin = await request(app)
    .get("/api/v1/admin/session")
    .set(privateHeaders("admin-token"));
  assert.equal(admin.status, 200);
  assert.equal(admin.body.data.role, "admin");
  assert.equal(admin.body.data.email, "admin@example.com");

  const customer = await request(app)
    .get("/api/v1/admin/session")
    .set(privateHeaders("customer-token"));
  assert.equal(customer.status, 403);
});

test("admin console data endpoints reject ordinary merchant accounts", async () => {
  const { app } = createTestContext();

  for (const path of [
    "/api/v1/admin/finance-summary",
    "/api/v1/admin/payment-links",
    "/api/v1/admin/transactions",
    "/api/v1/admin/commissions",
    "/api/v1/admin/settlements",
    "/api/v1/admin/audit-logs",
    "/api/v1/admin/users/11111111-1111-1111-1111-111111111111",
  ]) {
    const response = await request(app)
      .get(path)
      .set(privateHeaders("customer-token"));
    assert.equal(response.status, 403, path);
    assert.equal(response.body.error.code, "forbidden", path);
  }
});

test("administrators can load the financial summary", async () => {
  const { app } = createTestContext();
  const response = await request(app)
    .get("/api/v1/admin/finance-summary")
    .set(privateHeaders("admin-token"));
  assert.equal(response.status, 200);
  assert.equal(response.body.data.available, true);
  assert.equal(response.body.data.merchantsTotal, 1);
});

test("admin health details report cache health without credentials", async () => {
  const { app } = createTestContext();

  const denied = await request(app)
    .get("/api/v1/health/details")
    .set(privateHeaders("customer-token"));
  assert.equal(denied.status, 403);

  const response = await request(app)
    .get("/api/v1/health/details")
    .set(privateHeaders("admin-token"));

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.checks.cache, {
    configured: false,
    adapter: null,
    reachable: false,
    metrics: { hits: 0, misses: 0, errors: 0, hitRate: null },
  });
  assert.doesNotMatch(JSON.stringify(response.body), /redis:\/\//i);
});

test("the dashboard uses one summary query, one revenue range and includes payouts", async () => {
  const context = createTestContext({
    dashboardCounts: {
      paymentLinkCount: 3,
      customerCount: 2,
      transactionCount: 9,
    },
    payoutTotals: [
      {
        currency: "NGN",
        status: "paid",
        amountMinor: 25_000,
        count: 1,
        lastPayoutAt: "2026-12-10T10:00:00.000Z",
      },
    ],
  });

  const response = await request(context.app)
    .get("/api/v1/dashboard?range=weekly")
    .set(privateHeaders());

  assert.equal(response.status, 200);
  assert.equal(response.body.data.summary.paymentLinkCount, 3);
  assert.equal(response.body.data.summary.customerCount, 2);
  assert.equal(response.body.data.summary.transactionCount, 9);
  assert.equal(response.body.data.payouts[0].status, "paid");

  // Only the selected range was requested from the store.
  assert.equal(context.calls.getDashboardOverview?.[0]?.[0], "weekly");
  // The counts came from the summary RPC, so no count-only list queries ran.
  assert.equal(context.calls.listPaymentLinks, undefined);
  assert.equal(context.calls.listCustomers, undefined);
  assert.equal(context.calls.listTransactions, undefined);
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
      currency: "NGN",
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
      currency: "NGN",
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

test("the account CSV export records the merchant allocation, not the gross payment", async () => {
  const context = createTestContext({
    merchantTransactions: [
      {
        id: "t1",
        reference: "SHX-1",
        customerName: "Ada",
        description: "Course registration",
        amountMinor: 150_000,
        merchantAmountMinor: 148_500,
        currency: "NGN",
        createdAt: "2026-01-05T10:00:00.000Z",
        status: "successful",
      },
    ],
  });
  const response = await request(context.app)
    .get("/api/v1/reports/export.csv?from=2026-01-01T00:00:00.000Z&to=2026-01-31T23:59:59.999Z")
    .set(privateHeaders());

  assert.equal(response.status, 200);
  assert.match(String(response.headers["content-type"]), /text\/csv/);
  const csv = response.text;
  assert.match(csv, /"reference"/);
  assert.match(csv, /"merchant_amount_minor"/);
  // NGN 1,500 commission on NGN 150,000 leaves NGN 148,500 for the merchant.
  assert.match(csv, /148500/);
  assert.doesNotMatch(csv, /150000/);
  assert.doesNotMatch(csv, /commission/i);
  // Merely an export of merchant payment records, not SHONAX revenue.
  assert.doesNotMatch(csv, /platform_commissions/);
});
