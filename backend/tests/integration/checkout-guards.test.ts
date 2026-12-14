import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";
import { isPlausiblePhoneNumber } from "../../src/server/payments/payment-service.js";

const checkoutBody = (quoteId: string) => ({
  name: "Guest Buyer",
  email: "guest@example.com",
  currency: "USD",
  fxQuoteId: quoteId,
});

test("phone numbers need a plausible international format", () => {
  for (const phone of ["+234 800 000 0000", "(080) 123-4567", "08012345678"]) {
    assert.equal(isPlausiblePhoneNumber(phone), true, phone);
  }
  for (const phone of ["", "12", "abc-def", "+234", "12345678901234567890"]) {
    assert.equal(isPlausiblePhoneNumber(phone), false, phone);
  }
});

test("checkout rejects a malformed customer phone before creating a payment", async () => {
  const context = createTestContext({ link: { collectPhone: true } });
  const quoteId = [...context.quotes.keys()][0]!;

  const response = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-bad-phone-1")
    .send({ ...checkoutBody(quoteId), phone: "not-a-phone" });

  assert.equal(response.status, 400);
  assert.match(response.body.error.message, /valid phone number/);
  assert.equal(context.calls.createPayment, undefined);
});

test("checkout accepts a well-formed international phone", async () => {
  const context = createTestContext({ link: { collectPhone: true } });
  const quoteId = [...context.quotes.keys()][0]!;

  const response = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-good-phone-1")
    .send({ ...checkoutBody(quoteId), phone: "+234 800 000 0000" });

  assert.equal(response.status, 201);
  const created = context.calls.createPayment?.[0]?.[0] as {
    customerPhone: string | null;
  };
  assert.equal(created.customerPhone, "+234 800 000 0000");
});

test("custom tel fields reject numbers with too few digits", async () => {
  const context = createTestContext({
    link: {
      customFields: [
        { id: "alt_phone", label: "Alternate phone", type: "tel", required: true },
      ],
    },
  });
  const quoteId = [...context.quotes.keys()][0]!;

  const response = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-tel-field-1")
    .send({
      ...checkoutBody(quoteId),
      customFields: { alt_phone: "123" },
    });

  assert.equal(response.status, 400);
  assert.match(response.body.error.message, /valid phone number/);
  assert.equal(context.calls.createPayment, undefined);
});
