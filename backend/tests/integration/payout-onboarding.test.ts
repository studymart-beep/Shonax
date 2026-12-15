import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const customerHeaders = { Authorization: "Bearer customer-token" };

function checkoutBody(quoteId: string, currency = "NGN") {
  return {
    name: "Guest Buyer",
    email: "guest@example.com",
    currency,
    fxQuoteId: quoteId,
  };
}

function firstQuoteId(context: ReturnType<typeof createTestContext>): string {
  return [...context.quotes.keys()][0]!;
}

test("an existing merchant with a valid subaccount can initialize checkout", async () => {
  const context = createTestContext({
    providerName: "paystack",
    payoutSubaccountCode: "ACCT_existing_merchant",
  });

  const link = await request(context.app).get(
    "/api/v1/public/payment-links/lnk_test",
  );
  assert.equal(link.body.data.payoutReady, true);
  assert.equal(link.body.data.checkoutAvailable, true);

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "onboarding-existing-1")
    .send(checkoutBody(firstQuoteId(context)));

  assert.equal(checkout.status, 201, JSON.stringify(checkout.body));
  const init = context.calls.initializePayment?.[0]?.[0] as {
    subaccountCode?: string;
  };
  assert.equal(init.subaccountCode, "ACCT_existing_merchant");
});

test("a new merchant who completes bank setup can initialize checkout", async () => {
  const context = createTestContext({ providerName: "paystack" });

  // Before setup, checkout is explicitly unavailable.
  const before = await request(context.app).get(
    "/api/v1/public/payment-links/lnk_test",
  );
  assert.equal(before.body.data.payoutReady, false);
  assert.equal(before.body.data.checkoutAvailable, false);

  const setup = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({ bankName: "Test Bank", accountNumber: "0123456789" });

  assert.equal(setup.status, 200, JSON.stringify(setup.body));
  assert.equal(setup.body.data.hasAccount, true);
  assert.equal(setup.body.data.payout.settlementReady, true);

  const after = await request(context.app).get(
    "/api/v1/public/payment-links/lnk_test",
  );
  assert.equal(after.body.data.payoutReady, true);
  assert.equal(after.body.data.checkoutAvailable, true);

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "onboarding-new-1")
    .send(checkoutBody(firstQuoteId(context)));

  assert.equal(checkout.status, 201, JSON.stringify(checkout.body));
  const init = context.calls.initializePayment?.[0]?.[0] as {
    subaccountCode?: string;
  };
  assert.equal(init.subaccountCode, "ACCT_test_1");
});

test("a merchant without bank details gets a clear setup error, not a checkout", async () => {
  const context = createTestContext({ providerName: "paystack" });

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "onboarding-missing-1")
    .send(checkoutBody(firstQuoteId(context)));

  assert.equal(checkout.status, 409);
  assert.match(checkout.body.error.message, /payout account/);
  assert.match(checkout.body.error.message, /No amount has been charged/);
  assert.equal(context.calls.createPayment, undefined);
  assert.equal(context.calls.initializePayment, undefined);
});

test("a failed subaccount creation can be retried and saves exactly once", async () => {
  const context = createTestContext({
    providerName: "paystack",
    subaccountCreationFailures: 1,
  });

  const first = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({ bankName: "Test Bank", accountNumber: "0123456789" });

  assert.equal(first.status, 502);
  assert.equal(first.body.error.code, "settlement_setup_failed");
  assert.match(first.body.error.message, /retry/i);
  // Nothing was half-saved.
  assert.equal(context.calls.upsertPayoutAccount, undefined);

  const retry = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({ bankName: "Test Bank", accountNumber: "0123456789" });

  assert.equal(retry.status, 200, JSON.stringify(retry.body));
  assert.equal(retry.body.data.payout.settlementReady, true);
  assert.equal(
    (context.calls.createPaystackSubaccount as unknown[][])?.length,
    2,
  );
  assert.equal((context.calls.upsertPayoutAccount as unknown[][])?.length, 1);
});

test("an existing provider subaccount is adopted instead of creating a duplicate", async () => {
  const context = createTestContext({
    providerName: "paystack",
    existingProviderSubaccount: "ACCT_recovered_provider",
  });

  const response = await request(context.app)
    .post("/api/v1/account/payout-account")
    .set(customerHeaders)
    .send({ bankName: "Test Bank", accountNumber: "0123456789" });

  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.data.payout.settlementReady, true);
  assert.equal(context.calls.createPaystackSubaccount, undefined);

  const saved = (context.calls.upsertPayoutAccount as unknown[][])?.[0]?.[0] as {
    subaccountCode?: string;
  };
  assert.equal(saved.subaccountCode, "ACCT_recovered_provider");
});

test("a stored numeric provider id is treated as not connected", async () => {
  const context = createTestContext({
    providerName: "paystack",
    payoutSubaccountCode: "1234567",
  });

  const account = await request(context.app)
    .get("/api/v1/account/payout-account")
    .set(customerHeaders);
  assert.equal(account.status, 200);
  assert.equal(account.body.data.payout.settlementReady, false);

  const link = await request(context.app).get(
    "/api/v1/public/payment-links/lnk_test",
  );
  assert.equal(link.body.data.payoutReady, false);
  assert.equal(link.body.data.checkoutAvailable, false);

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "onboarding-invalid-code-1")
    .send(checkoutBody(firstQuoteId(context)));
  assert.equal(checkout.status, 409);
  assert.match(checkout.body.error.message, /payout account/);
  assert.equal(context.calls.createPayment, undefined);
});

test("one merchant's subaccount is never used for another merchant's link", async () => {
  const otherMerchantId =
    "22222222-2222-2222-2222-222222222222";

  const context = createTestContext({
    providerName: "paystack",
    payoutSubaccountCodes: {
      [otherMerchantId]: "ACCT_other_merchant",
    },
  });

  // The link belongs to customer-token, which has no settlement account.
  const link = await request(context.app).get(
    "/api/v1/public/payment-links/lnk_test",
  );
  assert.equal(link.body.data.payoutReady, false);

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "onboarding-isolation-1")
    .send(checkoutBody(firstQuoteId(context)));

  assert.equal(checkout.status, 409);
  assert.equal(context.calls.createPayment, undefined);
  const lookup = (context.calls.getPayoutAccount as unknown[][])?.[0]?.[0];
  assert.equal(lookup, context.identities["customer-token"]!.id);
});

test("checkout uses the link owner and the link amount, ignoring client overrides", async () => {
  const ownerId = "11111111-1111-1111-1111-111111111111";
  const context = createTestContext({
    providerName: "paystack",
    payoutSubaccountCodes: { [ownerId]: "ACCT_link_owner" },
  });

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "onboarding-ownership-1")
    .send({
      ...checkoutBody(firstQuoteId(context)),
      // Unknown fields must never redirect money or change the charge.
      ownerId: "22222222-2222-2222-2222-222222222222",
      amountMinor: 1,
      subaccountCode: "ACCT_attacker",
    });

  assert.equal(checkout.status, 201, JSON.stringify(checkout.body));
  const created = context.calls.createPayment?.[0]?.[0] as {
    amountMinor: number;
    ownerId: string;
  };
  assert.equal(created.amountMinor, context.link.amountMinor);
  assert.equal(created.ownerId, ownerId);

  const init = context.calls.initializePayment?.[0]?.[0] as {
    amountMinor?: number;
    subaccountCode?: string;
  };
  assert.equal(init.subaccountCode, "ACCT_link_owner");
  assert.equal(init.amountMinor, context.link.amountMinor);
});

test("the settlement bank list is available to the merchant form", async () => {
  const context = createTestContext({
    providerBanks: [
      { code: "058", name: "Guaranty Trust Bank" },
      { code: "044", name: "Access Bank" },
    ],
  });

  const response = await request(context.app)
    .get("/api/v1/account/payout-account/banks")
    .set(customerHeaders);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.banks, [
    { code: "058", name: "Guaranty Trust Bank" },
    { code: "044", name: "Access Bank" },
  ]);
});

test("confirming a settlement account without a usable subaccount is refused", async () => {
  const context = createTestContext({
    providerName: "paystack",
    payoutSubaccountCode: "1234567",
  });

  const response = await request(context.app)
    .post("/api/v1/account/payout-account/confirm")
    .set(customerHeaders);

  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, "settlement_setup_incomplete");
  assert.equal(context.calls.confirmPayoutAccount, undefined);
});

test("an already connected settlement account reports already confirmed", async () => {
  const context = createTestContext({
    providerName: "paystack",
    payoutSubaccountCode: "ACCT_connected",
  });

  const response = await request(context.app)
    .post("/api/v1/account/payout-account/confirm")
    .set(customerHeaders);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.alreadyConfirmed, true);
});

test("confirming with no settlement account at all returns a clear error", async () => {
  const context = createTestContext({ providerName: "paystack" });

  const response = await request(context.app)
    .post("/api/v1/account/payout-account/confirm")
    .set(customerHeaders);

  assert.equal(response.status, 404);
  assert.equal(response.body.error.code, "no_payout_account");
});
