import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const ownerHeaders = { Authorization: "Bearer customer-token" };
const otherHeaders = { Authorization: "Bearer other-customer-token" };
const LINK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function checkoutBody(quoteId: string, currency = "USD") {
  return {
    name: "Guest Buyer",
    email: "guest@example.com",
    currency,
    fxQuoteId: quoteId,
  };
}

test("public payment links expose only buyer-safe fields", async () => {
  const { app } = createTestContext();
  const response = await request(app).get("/api/v1/public/payment-links/lnk_test");

  assert.equal(response.status, 200);
  assert.equal(response.body.data.code, "lnk_test");
  assert.equal(response.body.data.businessName, "Test Business");
  assert.equal(response.body.data.checkoutAvailable, true);
  assert.equal(response.body.data.providerConfigured, true);
  assert.equal(response.body.data.id, undefined);
  assert.equal(response.body.data.ownerId, undefined);
});

test("unknown and disabled payment links are not open for checkout", async () => {
  const unknown = await request(createTestContext().app).get(
    "/api/v1/public/payment-links/does_not_exist",
  );
  assert.equal(unknown.status, 404);

  const context = createTestContext({ link: { status: "disabled" } });
  const response = await request(context.app).get(
    "/api/v1/public/payment-links/lnk_test",
  );
  assert.equal(response.status, 200);
  assert.equal(response.body.data.checkoutAvailable, false);

  const quoteId = [...context.quotes.keys()][0]!;
  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-disabled-1")
    .send(checkoutBody(quoteId));
  assert.equal(checkout.status, 409);
  assert.equal(checkout.body.error.code, "conflict");
});

test("expired payment links reject checkout", async () => {
  const context = createTestContext({
    link: { expiresAt: new Date(Date.now() - 60_000).toISOString() },
  });
  const quoteId = [...context.quotes.keys()][0]!;

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-expired-1")
    .send(checkoutBody(quoteId));

  assert.equal(checkout.status, 409);
  assert.match(checkout.body.error.message, /expired/i);
});

test("the server issues an FX quote and locks the converted amount", async () => {
  const context = createTestContext();

  const quoteResponse = await request(context.app)
    .post("/api/v1/public/fx/quotes")
    .send({ linkCode: "lnk_test", targetCurrency: "NGN" });

  assert.equal(quoteResponse.status, 201);
  const quote = quoteResponse.body.data;
  assert.equal(quote.baseCurrency, "USD");
  assert.equal(quote.currency, "NGN");
  assert.equal(quote.amountMinor, undefined);
  assert.equal(quote.convertedAmountMinor, 8_000_000);
  assert.equal(quote.rate, 1600);
  assert.ok(quote.expiresAt);

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-ngn-1")
    .send(checkoutBody(quote.id, "NGN"));

  assert.equal(checkout.status, 201);
  assert.equal(checkout.body.data.currency, "NGN");
  assert.equal(checkout.body.data.amountMinor, 8_000_000);
  assert.equal(checkout.body.data.baseAmountMinor, 5000);
  assert.equal(checkout.body.data.baseCurrency, "USD");
  assert.equal(checkout.body.data.fxQuoteId, quote.id);
  assert.ok(checkout.body.data.checkoutUrl);

  const created = context.calls.createPayment?.[0]?.[0] as {
    amountMinor: number;
    currency: string;
    fxQuoteId: string;
    idempotencyKey: string;
  };
  assert.equal(created.amountMinor, 8_000_000);
  assert.equal(created.currency, "NGN");
  assert.equal(created.fxQuoteId, quote.id);
  assert.equal(created.idempotencyKey, "checkout-ngn-1");
  assert.equal(context.calls.consumeFxQuote?.length, 1);
});

test("a locked quote cannot be reused for a second payment", async () => {
  const context = createTestContext();
  const quoteId = [...context.quotes.keys()][0]!;

  const first = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-reuse-1")
    .send(checkoutBody(quoteId));
  assert.equal(first.status, 201);

  const second = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-reuse-2")
    .send(checkoutBody(quoteId));
  assert.equal(second.status, 409);
  assert.equal(second.body.error.code, "fx_quote_invalid");
});

test("the browser cannot substitute a different checkout currency", async () => {
  const context = createTestContext();
  const quoteId = [...context.quotes.keys()][0]!;

  const response = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-mismatch-1")
    .send(checkoutBody(quoteId, "NGN"));

  assert.equal(response.status, 400);
  assert.match(response.body.error.message, /locked FX quote/);
  assert.equal(context.calls.createPayment, undefined);
});

test("checkout requires the link's required customer fields", async () => {
  const context = createTestContext({
    link: { collectPhone: true },
  });
  const quoteId = [...context.quotes.keys()][0]!;

  const response = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-phone-1")
    .send(checkoutBody(quoteId));

  assert.equal(response.status, 400);
  assert.match(response.body.error.message, /phone/);
  assert.equal(context.calls.createPayment, undefined);
});

test("custom field answers are validated against the link and stored", async () => {
  const context = createTestContext({
    link: {
      customFields: [
        { id: "order", label: "Order number", type: "text", required: true },
        { id: "notes", label: "Notes", type: "text", required: false },
      ],
    },
  });
  const quoteId = [...context.quotes.keys()][0]!;

  const missing = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-custom-missing")
    .send(checkoutBody(quoteId));
  assert.equal(missing.status, 400);
  assert.match(missing.body.error.message, /Order number/);
  assert.equal(context.calls.createPayment, undefined);

  const unknown = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-custom-unknown")
    .send({
      ...checkoutBody(quoteId),
      customFields: { order: "A-1", unexpected: "x" },
    });
  assert.equal(unknown.status, 400);
  assert.match(unknown.body.error.message, /do not belong/);

  const accepted = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-custom-valid")
    .send({
      ...checkoutBody(quoteId),
      customFields: { order: "A-1", notes: "Leave at reception" },
    });
  assert.equal(accepted.status, 201);

  const created = context.calls.createPayment?.[0]?.[0] as {
    customFieldResponses: Record<string, string>;
  };
  assert.deepEqual(created.customFieldResponses, {
    order: "A-1",
    notes: "Leave at reception",
  });
});

test("payment status endpoints only read provider state", async () => {
  const context = createTestContext();
  const status = await request(context.app).get(
    "/api/v1/public/payments/shx_test_reference",
  );
  assert.equal(status.status, 200);
  assert.equal(status.body.data.reference, "shx_test_reference");
  assert.equal(status.body.data.status, "pending");

  const unknown = await request(context.app).get(
    "/api/v1/public/payments/unknown_reference",
  );
  assert.equal(unknown.status, 404);
});

test("owners create links and only their own links are visible", async () => {
  const context = createTestContext();

  const created = await request(context.app)
    .post("/api/v1/payment-links")
    .set(ownerHeaders)
    .send({
      title: "Design retainer",
      amountMinor: 250_000,
      currency: "NGN",
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.title, "Design retainer");

  const own = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}`)
    .set(ownerHeaders);
  assert.equal(own.status, 200);

  const other = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}`)
    .set(otherHeaders);
  assert.equal(other.status, 404);

  const anonymous = await request(context.app).get(
    `/api/v1/payment-links/${LINK_ID}`,
  );
  assert.equal(anonymous.status, 401);
});

test("links expose per-link stats, payments and audit data", async () => {
  const context = createTestContext();

  const stats = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}/stats`)
    .set(ownerHeaders);
  assert.equal(stats.status, 200);
  assert.equal(stats.body.data.paymentLinkId, LINK_ID);
  assert.deepEqual(stats.body.data.collected, []);

  const payments = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}/payments`)
    .set(ownerHeaders);
  assert.equal(payments.status, 200);
  assert.deepEqual(payments.body.data, []);

  const audit = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}/audit`)
    .set(ownerHeaders);
  assert.equal(audit.status, 200);
  assert.deepEqual(audit.body.data, []);

  const other = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}/stats`)
    .set(otherHeaders);
  assert.equal(other.status, 404);
});

test("changing amount or currency after success requires explicit confirmation", async () => {
  const context = createTestContext({
    linkStats: { successfulPayments: 1 },
  });

  const blocked = await request(context.app)
    .patch(`/api/v1/payment-links/${LINK_ID}`)
    .set(ownerHeaders)
    .send({ amountMinor: 6000 });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.error.code, "conflict");
  assert.equal(blocked.body.error.details.successfulPayments, 1);

  const confirmed = await request(context.app)
    .patch(`/api/v1/payment-links/${LINK_ID}`)
    .set(ownerHeaders)
    .send({ amountMinor: 6000, confirmHistoricalImpact: true });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.data.amountMinor, 6000);
});

test("the merchant subaccount is passed to the provider at initialization", async () => {
  const context = createTestContext({
    providerName: "paystack",
    payoutSubaccountCode: "ACCT_test_split_1",
  });
  const quoteId = [...context.quotes.keys()][0]!;

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-split-1")
    .send(checkoutBody(quoteId));

  assert.equal(checkout.status, 201);
  const initInput = context.calls.initializePayment?.[0]?.[0] as {
    subaccountCode?: string;
    percentageCharge?: number;
  };
  assert.equal(initInput.subaccountCode, "ACCT_test_split_1");
  // The split percentage lives on the subaccount, never in initialization.
  assert.equal(initInput.percentageCharge, undefined);
});

test("paystack checkout fails closed when the merchant has no subaccount", async () => {
  const context = createTestContext({ providerName: "paystack" });
  const quoteId = [...context.quotes.keys()][0]!;

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-nosplit-1")
    .send(checkoutBody(quoteId));

  assert.equal(checkout.status, 409);
  assert.match(checkout.body.error.message, /payout account/);
  assert.equal(context.calls.createPayment, undefined);
  assert.equal(context.calls.initializePayment, undefined);
});

test("public verify records a verified success and accrues commission once", async () => {
  const context = createTestContext();

  const response = await request(context.app).post(
    "/api/v1/public/payments/shx_test_reference/verify",
  );

  assert.equal(response.status, 200);
  const update = context.calls.markPaymentVerified?.[0]?.[0] as {
    status: string;
  };
  assert.equal(update.status, "successful");
  assert.equal(context.calls.createCommission?.length, 1);
  const commission = context.calls.createCommission?.[0]?.[0] as {
    amountMinor: number;
    rateBps: number;
  };
  // 2.5% of 5000 minor units at the configured test rate.
  assert.equal(commission.amountMinor, 125);
  assert.equal(commission.rateBps, 250);
});

test("public verify rejects an amount mismatch and records no commission", async () => {
  const context = createTestContext({
    verifiedPayment: {
      providerPaymentId: "pi_test_123",
      status: "successful",
      providerStatus: "succeeded",
      amountMinor: 4999,
      currency: "USD",
    },
  });

  const response = await request(context.app).post(
    "/api/v1/public/payments/shx_test_reference/verify",
  );

  assert.equal(response.status, 409);
  const update = context.calls.markPaymentVerified?.[0]?.[0] as {
    status: string;
    providerStatus: string;
  };
  assert.equal(update.status, "failed");
  assert.equal(update.providerStatus, "amount_currency_or_reference_mismatch");
  assert.equal(context.calls.createCommission, undefined);
});

test("editing non-financial fields never needs historical confirmation", async () => {
  const context = createTestContext({
    linkStats: { successfulPayments: 1 },
  });

  const response = await request(context.app)
    .patch(`/api/v1/payment-links/${LINK_ID}`)
    .set(ownerHeaders)
    .send({ title: "Updated title" });
  assert.equal(response.status, 200);
  assert.equal(response.body.data.title, "Updated title");
});
