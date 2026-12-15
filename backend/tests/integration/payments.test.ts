import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const ownerHeaders = { Authorization: "Bearer customer-token" };
const otherHeaders = { Authorization: "Bearer other-customer-token" };
const LINK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function checkoutBody(quoteId: string, currency = "NGN") {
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

test("a branded slug resolves the same public link while checkout keeps using the code", async () => {
  const context = createTestContext({ link: { slug: "course-reg" } });

  const branded = await request(context.app).get(
    "/api/v1/public/payment-links/by-slug/course-reg",
  );
  assert.equal(branded.status, 200);
  assert.equal(branded.body.data.code, "lnk_test");
  assert.equal(branded.body.data.slug, "course-reg");
  assert.equal(branded.body.data.checkoutAvailable, true);

  // The slug is only a read alias: no internal id is exposed.
  assert.equal(branded.body.data.id, undefined);
  assert.equal(branded.body.data.ownerId, undefined);

  const missing = await request(context.app).get(
    "/api/v1/public/payment-links/by-slug/does-not-exist",
  );
  assert.equal(missing.status, 404);
});

test("branded slugs keep disabled and expired access rules", async () => {
  const disabled = createTestContext({
    link: { slug: "disabled-link", status: "disabled" },
  });
  const disabledResponse = await request(disabled.app).get(
    "/api/v1/public/payment-links/by-slug/disabled-link",
  );
  assert.equal(disabledResponse.status, 200);
  assert.equal(disabledResponse.body.data.status, "disabled");
  assert.equal(disabledResponse.body.data.checkoutAvailable, false);

  const expired = createTestContext({
    link: { slug: "expired-link", expiresAt: "2020-01-01T00:00:00.000Z" },
  });
  const expiredResponse = await request(expired.app).get(
    "/api/v1/public/payment-links/by-slug/expired-link",
  );
  assert.equal(expiredResponse.status, 200);
  assert.equal(expiredResponse.body.data.status, "expired");
  assert.equal(expiredResponse.body.data.checkoutAvailable, false);

  // A deleted/unknown link is a 404, never another merchant's record.
  const missing = await request(expired.app).get(
    "/api/v1/public/payment-links/by-slug/unknown-link",
  );
  assert.equal(missing.status, 404);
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

test("the server issues an NGN-only quote and locks the link amount", async () => {
  const context = createTestContext();

  const quoteResponse = await request(context.app)
    .post("/api/v1/public/fx/quotes")
    .send({ linkCode: "lnk_test", targetCurrency: "NGN" });

  assert.equal(quoteResponse.status, 201);
  const quote = quoteResponse.body.data;
  assert.equal(quote.baseCurrency, "NGN");
  assert.equal(quote.currency, "NGN");
  assert.equal(quote.amountMinor, undefined);
  assert.equal(quote.convertedAmountMinor, context.link.amountMinor);
  assert.equal(quote.rate, 1);
  assert.ok(quote.expiresAt);

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-ngn-1")
    .send(checkoutBody(quote.id, "NGN"));

  assert.equal(checkout.status, 201);
  assert.equal(checkout.body.data.currency, "NGN");
  assert.equal(checkout.body.data.amountMinor, context.link.amountMinor);
  assert.equal(checkout.body.data.baseAmountMinor, context.link.amountMinor);
  assert.equal(checkout.body.data.baseCurrency, "NGN");
  assert.equal(checkout.body.data.fxQuoteId, quote.id);
  assert.ok(checkout.body.data.checkoutUrl);

  const created = context.calls.createPayment?.[0]?.[0] as {
    amountMinor: number;
    currency: string;
    fxQuoteId: string;
    idempotencyKey: string;
  };
  assert.equal(created.amountMinor, context.link.amountMinor);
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

test("the browser cannot submit a foreign checkout currency", async () => {
  const context = createTestContext();
  const quoteId = [...context.quotes.keys()][0]!;

  const response = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-mismatch-1")
    .send(checkoutBody(quoteId, "USD"));

  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, "validation_error");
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

test("an existing link's currency can never be changed", async () => {
  const context = createTestContext();

  const changed = await request(context.app)
    .patch(`/api/v1/payment-links/${LINK_ID}`)
    .set(ownerHeaders)
    .send({ currency: "USD" });
  assert.equal(changed.status, 409);
  assert.equal(changed.body.error.code, "currency_locked");

  const unchanged = await request(context.app)
    .patch(`/api/v1/payment-links/${LINK_ID}`)
    .set(ownerHeaders)
    .send({ currency: "NGN", title: "Renamed link" });
  assert.equal(unchanged.status, 200);
  assert.equal(unchanged.body.data.currency, "NGN");
  assert.equal(unchanged.body.data.title, "Renamed link");
});

test("the merchant subaccount is passed to the provider at initialization", async () => {
  const context = createTestContext({
    providerName: "paystack",
    payoutSubaccountCode: "ACCT_test_split_1",
    // NGN has the documented Paystack fee schedule, so this exercises the
    // real gross-up + flat split path rather than a placeholder currency.
    link: { currency: "NGN" },
  });
  const quoteId = [...context.quotes.keys()][0]!;

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-split-1")
    .send(checkoutBody(quoteId, "NGN"));

  assert.equal(checkout.status, 201, JSON.stringify(checkout.body));
  const initInput = context.calls.initializePayment?.[0]?.[0] as {
    subaccountCode?: string;
    percentageCharge?: number;
    amountMinor?: number;
    transactionChargeMinor?: number;
  };
  assert.equal(initInput.subaccountCode, "ACCT_test_split_1");
  // The split percentage lives on the subaccount, never in initialization.
  assert.equal(initInput.percentageCharge, undefined);
  // SHONAX sends the merchant amount only. Paystack adds the customer-paid
  // processing fee at checkout from the account's dashboard setting, so there
  // is no second fee and no flat split override here.
  assert.equal(initInput.amountMinor, context.link.amountMinor);
  assert.equal(initInput.transactionChargeMinor, undefined);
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

test("payment link summary, deactivation and retention-aware deletion", async () => {
  const context = createTestContext();

  const summary = await request(context.app)
    .get("/api/v1/payment-links/summary")
    .set(ownerHeaders);
  assert.equal(summary.status, 200);
  assert.equal(summary.body.data.totalLinks, 1);

  const anonymousSummary = await request(context.app).get(
    "/api/v1/payment-links/summary",
  );
  assert.equal(anonymousSummary.status, 401);

  const foreignDeactivate = await request(context.app)
    .delete(`/api/v1/payment-links/${LINK_ID}`)
    .set(otherHeaders);
  assert.equal(foreignDeactivate.status, 404);

  // DELETE keeps its original meaning: deactivate, never delete.
  const deactivated = await request(context.app)
    .delete(`/api/v1/payment-links/${LINK_ID}`)
    .set(ownerHeaders);
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.data.status, "disabled");
  assert.equal(deactivated.body.data.id, LINK_ID);

  const removed = await request(context.app)
    .delete(`/api/v1/payment-links/${LINK_ID}/permanent`)
    .set(ownerHeaders);
  assert.equal(removed.status, 200);
  assert.equal(removed.body.data.deleted, true);

  // A link with payment records is never hard-deleted.
  const withHistory = createTestContext({ linkStats: { successfulPayments: 1 } });
  const retained = await request(withHistory.app)
    .delete(`/api/v1/payment-links/${LINK_ID}/permanent`)
    .set(ownerHeaders);
  assert.equal(retained.status, 409);
  assert.match(retained.body.error.message, /Deactivate/i);
});

test("permanent deletion cleans only this link's private uploads", async () => {
  const context = createTestContext();
  const ownerId = context.identities["customer-token"]!.id;
  const now = new Date().toISOString();
  const ownUpload = {
    id: "99999999-9999-4999-8999-999999999999",
    ownerId,
    paymentLinkId: LINK_ID,
    submissionId: null,
    paymentId: null,
    fieldId: "document",
    storagePath: "checkout-uploads/own-link/file.pdf",
    originalName: "file.pdf",
    contentType: "application/pdf",
    sizeBytes: 10,
    status: "verified" as const,
    checksumSha256: null,
    createdAt: now,
    verifiedAt: now,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
  const foreignUpload = {
    ...ownUpload,
    id: "88888888-8888-4888-8888-888888888888",
    ownerId: context.identities["other-customer-token"]!.id,
    paymentLinkId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    storagePath: "checkout-uploads/other-link/file.pdf",
  };
  context.uploads.set(ownUpload.id, ownUpload);
  context.uploads.set(foreignUpload.id, foreignUpload);
  context.storageBuffers.set(ownUpload.storagePath, Buffer.from("own"));
  context.storageBuffers.set(foreignUpload.storagePath, Buffer.from("other"));

  const removed = await request(context.app)
    .delete(`/api/v1/payment-links/${LINK_ID}/permanent`)
    .set(ownerHeaders);
  assert.equal(removed.status, 200);
  assert.equal(removed.body.data.storageObjectsRemoved, 1);
  assert.equal(context.storageBuffers.has(ownUpload.storagePath), false);
  assert.equal(context.storageBuffers.has(foreignUpload.storagePath), true);
  assert.ok(context.uploads.has(foreignUpload.id));
});

test("a storage cleanup failure aborts permanent deletion instead of orphaning files", async () => {
  const context = createTestContext({ storageRemoveFails: true });
  const ownerId = context.identities["customer-token"]!.id;
  const now = new Date().toISOString();
  const upload = {
    id: "77777777-7777-4777-8777-777777777777",
    ownerId,
    paymentLinkId: LINK_ID,
    submissionId: null,
    paymentId: null,
    fieldId: "document",
    storagePath: "checkout-uploads/own-link/keep.pdf",
    originalName: "keep.pdf",
    contentType: "application/pdf",
    sizeBytes: 10,
    status: "verified" as const,
    checksumSha256: null,
    createdAt: now,
    verifiedAt: now,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
  context.uploads.set(upload.id, upload);
  context.storageBuffers.set(upload.storagePath, Buffer.from("keep"));

  const failed = await request(context.app)
    .delete(`/api/v1/payment-links/${LINK_ID}/permanent`)
    .set(ownerHeaders);
  assert.equal(failed.status, 502);
  assert.equal(failed.body.error.code, "storage_cleanup_failed");
  assert.match(failed.body.error.message, /not deleted/i);
  // The link and its upload row are still present for a safe retry.
  assert.ok(context.uploads.has(upload.id));
  const stillThere = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}`)
    .set(ownerHeaders);
  assert.equal(stillThere.status, 200);
});

function binaryParser(
  res: NodeJS.ReadableStream,
  callback: (error: Error | null, body?: Buffer) => void,
) {
  const chunks: Buffer[] = [];
  res.on("data", (chunk: Buffer) => chunks.push(chunk));
  res.on("end", () => callback(null, Buffer.concat(chunks)));
}

function exportPayment(
  id: string,
  status: "successful" | "failed" | "pending" | "refunded" | "partially_refunded",
): import("../../src/server/data/types.js").PaymentLinkExportPayment {
  return {
    id,
    reference: `SHX-${id}`,
    status,
    amountMinor: 10000,
    currency: "NGN",
    baseAmountMinor: 10000,
    baseCurrency: "NGN",
    customerName: `Customer ${id}`,
    customerEmail: `${id}@example.com`,
    customerPhone: null,
    paymentMethod: "card",
    customFields: {},
    refundedMinor: status === "refunded" ? 10000 : status === "partially_refunded" ? 4000 : 0,
    commissionMinor: status === "successful" || status === "partially_refunded" ? 100 : 0,
    createdAt: "2026-12-10T12:00:00.000Z",
    verifiedAt: "2026-12-10T12:05:00.000Z",
  };
}

const exportColumns = ["reference", "amount", "currency"];

test("per-link report export enforces ownership, statuses and formats", async () => {
  const payments = [
    exportPayment("p1", "successful"),
    exportPayment("p2", "failed"),
    exportPayment("p3", "pending"),
    exportPayment("p4", "refunded"),
    exportPayment("p5", "partially_refunded"),
  ];
  const context = createTestContext({ exportPayments: payments });
  const requestBody = {
    format: "xlsx",
    statuses: ["successful"],
    customerFields: [],
    transactionColumns: exportColumns,
  };

  const foreign = await request(context.app)
    .post(`/api/v1/payment-links/${LINK_ID}/export`)
    .set(otherHeaders)
    .send(requestBody);
  assert.equal(foreign.status, 404);

  const successful = await request(context.app)
    .post(`/api/v1/payment-links/${LINK_ID}/export`)
    .set(ownerHeaders)
    .send(requestBody)
    .buffer(true)
    .parse(binaryParser);
  assert.equal(successful.status, 200);
  assert.match(successful.headers["content-type"], /spreadsheetml/);
  assert.match(successful.headers["content-disposition"], /\.xlsx"/);
  assert.ok(Buffer.isBuffer(successful.body) && successful.body.length > 0);

  for (const [status, expected] of [
    ["failed", 200],
    ["pending", 200],
    ["refunded", 200],
    ["partially_refunded", 200],
  ] as const) {
    const response = await request(context.app)
      .post(`/api/v1/payment-links/${LINK_ID}/export`)
      .set(ownerHeaders)
      .send({ ...requestBody, statuses: [status] })
      .buffer(true)
      .parse(binaryParser);
    assert.equal(response.status, expected, status);
  }

  const multi = await request(context.app)
    .post(`/api/v1/payment-links/${LINK_ID}/export`)
    .set(ownerHeaders)
    .send({
      ...requestBody,
      format: "pdf",
      statuses: ["successful", "failed", "pending"],
    })
    .buffer(true)
    .parse(binaryParser);
  assert.equal(multi.status, 200);
  assert.match(multi.headers["content-type"], /application\/pdf/);
  assert.ok(Buffer.isBuffer(multi.body));
  assert.ok(multi.body.subarray(0, 5).toString() === "%PDF-");
});

test("report export reports empty selections, empty results and allows deactivated links", async () => {
  const context = createTestContext();
  const baseBody = {
    format: "pdf",
    statuses: ["successful"],
    customerFields: [],
    transactionColumns: exportColumns,
  };

  const noRecords = await request(context.app)
    .post(`/api/v1/payment-links/${LINK_ID}/export`)
    .set(ownerHeaders)
    .send(baseBody);
  assert.equal(noRecords.status, 400);
  assert.equal(noRecords.body.error.code, "no_records");

  const noStatuses = await request(context.app)
    .post(`/api/v1/payment-links/${LINK_ID}/export`)
    .set(ownerHeaders)
    .send({ ...baseBody, statuses: [] });
  assert.equal(noStatuses.status, 400);

  const noColumns = await request(context.app)
    .post(`/api/v1/payment-links/${LINK_ID}/export`)
    .set(ownerHeaders)
    .send({ ...baseBody, customerFields: [], transactionColumns: [] });
  assert.equal(noColumns.status, 400);
  assert.equal(noColumns.body.error.code, "no_fields");

  const amountWithoutCurrency = await request(context.app)
    .post(`/api/v1/payment-links/${LINK_ID}/export`)
    .set(ownerHeaders)
    .send({ ...baseBody, transactionColumns: ["reference", "amount"] });
  assert.equal(amountWithoutCurrency.status, 400);

  const disabled = createTestContext({
    link: { status: "disabled" },
    exportPayments: [exportPayment("p1", "successful")],
  });
  const disabledExport = await request(disabled.app)
    .post(`/api/v1/payment-links/${LINK_ID}/export`)
    .set(ownerHeaders)
    .send(baseBody)
    .buffer(true)
    .parse(binaryParser);
  assert.equal(disabledExport.status, 200);
});

test("report export retrieves more than 1,000 records without truncation", async () => {
  const many = Array.from({ length: 1001 }, (_, index) =>
    exportPayment(`p${index}`, "successful"),
  );
  const context = createTestContext({ exportPayments: many });

  const response = await request(context.app)
    .post(`/api/v1/payment-links/${LINK_ID}/export`)
    .set(ownerHeaders)
    .send({
      format: "xlsx",
      statuses: ["successful"],
      customerFields: [],
      transactionColumns: exportColumns,
    })
    .buffer(true)
    .parse(binaryParser);

  assert.equal(response.status, 200);
  const audit = (context.calls.audit ?? []).at(-1)?.[0] as {
    metadata: { recordCount: number };
  };
  assert.equal(audit.metadata.recordCount, 1001);
});
