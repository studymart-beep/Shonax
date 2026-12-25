import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import pino from "pino";
import { loadConfig } from "../../src/server/config.js";
import {
  PaystackPaymentProvider,
  mapPaystackStatus,
  verifyLegacyPaystackSignature,
  verifyPaystackSignatureHeader,
  verifyPaystackWebhookSignature,
} from "../../src/server/payments/paystack-provider.js";

const SIGNING_SECRET = "whsec_test_signing_secret";
const SECRET_KEY = "sk_test_example_secret";
const rawBody = Buffer.from(
  JSON.stringify({ event: "charge.success", data: { reference: "shx_ref_1" } }),
);

function modernHeader(timestamp: number, secret = SIGNING_SECRET, body = rawBody) {
  const digest = createHmac("sha512", secret)
    .update(`${timestamp}.`)
    .update(body)
    .digest("hex");
  return `t=${timestamp},v1=kid_test:${digest}`;
}

function legacySignature(secret = SECRET_KEY, body = rawBody) {
  return createHmac("sha512", secret).update(body).digest("hex");
}

test("modern Paystack-Signature header validates within the tolerance", () => {
  const now = 1_800_000_000;
  assert.equal(
    verifyPaystackSignatureHeader(rawBody, modernHeader(now), SIGNING_SECRET, now),
    true,
  );
});

test("modern Paystack-Signature rejects tampered bodies and wrong secrets", () => {
  const now = 1_800_000_000;
  const header = modernHeader(now);

  assert.equal(
    verifyPaystackSignatureHeader(
      Buffer.from('{"event":"charge.success","data":{}}'),
      header,
      SIGNING_SECRET,
      now,
    ),
    false,
  );
  assert.equal(
    verifyPaystackSignatureHeader(rawBody, header, "whsec_other_secret", now),
    false,
  );
});

test("modern Paystack-Signature rejects stale and future timestamps", () => {
  const now = 1_800_000_000;
  assert.equal(
    verifyPaystackSignatureHeader(rawBody, modernHeader(now - 301), SIGNING_SECRET, now),
    false,
  );
  assert.equal(
    verifyPaystackSignatureHeader(rawBody, modernHeader(now + 301), SIGNING_SECRET, now),
    false,
  );
  assert.equal(
    verifyPaystackSignatureHeader(rawBody, modernHeader(now - 300), SIGNING_SECRET, now),
    true,
  );
});

test("modern Paystack-Signature rejects malformed headers", () => {
  const now = 1_800_000_000;
  for (const header of [
    "",
    "t=1800000000",
    "v1=kid:abc",
    "t=not-a-number,v1=kid:abc",
    "t=1800000000,v1=kid:not-hex",
    "t=1800000000,v1=kid:abcd",
  ]) {
    assert.equal(
      verifyPaystackSignatureHeader(rawBody, header, SIGNING_SECRET, now),
      false,
      header,
    );
  }
});

test("multiple v1 signatures verify when any one matches (secret rotation)", () => {
  const now = 1_800_000_000;
  const current = createHmac("sha512", SIGNING_SECRET)
    .update(`${now}.`)
    .update(rawBody)
    .digest("hex");
  const stale = createHmac("sha512", "whsec_rotated_out_secret")
    .update(`${now}.`)
    .update(rawBody)
    .digest("hex");

  // Sender attaches signatures from both the outgoing and incoming secrets;
  // the incoming one is second and must still validate.
  const header = `t=${now},v1=kid_old:${stale},v1=kid_new:${current}`;
  assert.equal(
    verifyPaystackSignatureHeader(rawBody, header, SIGNING_SECRET, now),
    true,
  );

  // After rotation completes, a header carrying only the old secret's
  // signature must fail against the new secret.
  const oldOnly = `t=${now},v1=kid_old:${stale}`;
  assert.equal(
    verifyPaystackSignatureHeader(rawBody, oldOnly, SIGNING_SECRET, now),
    false,
  );

  // No matching signature among several candidates fails closed.
  const noneMatch = `t=${now},v1=kid_a:${"0".repeat(128)},v1=kid_b:${stale}`;
  assert.equal(
    verifyPaystackSignatureHeader(rawBody, noneMatch, SIGNING_SECRET, now),
    false,
  );
});

test("test-mode and live-mode signing secrets are not interchangeable", () => {
  const now = 1_800_000_000;
  const liveSecret = "whsec_live_signing_secret";
  const header = modernHeader(now, liveSecret);

  // A signature produced with the live signing secret never validates under
  // the test secret, and vice versa: verification fails closed.
  assert.equal(
    verifyPaystackSignatureHeader(rawBody, header, SIGNING_SECRET, now),
    false,
  );
  assert.equal(
    verifyPaystackSignatureHeader(rawBody, modernHeader(now), liveSecret, now),
    false,
  );
});

test("bare v1 hex without a key id is accepted when it matches", () => {
  const now = 1_800_000_000;
  const digest = createHmac("sha512", SIGNING_SECRET)
    .update(`${now}.`)
    .update(rawBody)
    .digest("hex");

  assert.equal(
    verifyPaystackSignatureHeader(rawBody, `t=${now},v1=${digest}`, SIGNING_SECRET, now),
    true,
  );
});

test("legacy x-paystack-signature validates the exact raw body", () => {
  assert.equal(
    verifyLegacyPaystackSignature(rawBody, legacySignature(), SECRET_KEY),
    true,
  );
  assert.equal(
    verifyLegacyPaystackSignature(
      Buffer.from("{}"),
      legacySignature(),
      SECRET_KEY,
    ),
    false,
  );
  assert.equal(
    verifyLegacyPaystackSignature(rawBody, legacySignature("sk_test_other"), SECRET_KEY),
    false,
  );
});

test("webhook verification prefers the modern header and never falls back", () => {
  const now = 1_800_000_000;
  const validLegacy = legacySignature();

  assert.equal(
    verifyPaystackWebhookSignature(
      rawBody,
      {
        "paystack-signature": modernHeader(now),
        "x-paystack-signature": validLegacy,
      },
      { secretKey: SECRET_KEY, signingSecret: SIGNING_SECRET, nowSeconds: now },
    ),
    true,
  );

  // A present-but-invalid modern signature must not be rescued by a valid
  // legacy signature.
  assert.equal(
    verifyPaystackWebhookSignature(
      rawBody,
      {
        "paystack-signature": modernHeader(now, "whsec_wrong"),
        "x-paystack-signature": validLegacy,
      },
      { secretKey: SECRET_KEY, signingSecret: SIGNING_SECRET, nowSeconds: now },
    ),
    false,
  );

  assert.equal(
    verifyPaystackWebhookSignature(
      rawBody,
      { "x-paystack-signature": validLegacy },
      { secretKey: SECRET_KEY, signingSecret: null, nowSeconds: now },
    ),
    true,
  );

  assert.equal(
    verifyPaystackWebhookSignature(rawBody, {}, {
      secretKey: SECRET_KEY,
      signingSecret: SIGNING_SECRET,
      nowSeconds: now,
    }),
    false,
  );
});

test("Paystack statuses map to SHONAX payment statuses", () => {
  assert.equal(mapPaystackStatus("success"), "successful");
  assert.equal(mapPaystackStatus("SUCCESS"), "successful");
  assert.equal(mapPaystackStatus("failed"), "failed");
  assert.equal(mapPaystackStatus("abandoned"), "cancelled");
  assert.equal(mapPaystackStatus("reversed"), "refunded");
  assert.equal(mapPaystackStatus("ongoing"), "processing");
  assert.equal(mapPaystackStatus("pending"), "pending");
  assert.equal(mapPaystackStatus("unknown-status"), "pending");
});

function testProvider() {
  const config = loadConfig({
    NODE_ENV: "test",
    CORS_ORIGINS: "http://localhost:3000",
    PAYMENT_PROVIDER: "paystack",
    PAYSTACK_MODE: "test",
    PAYSTACK_SECRET_KEY: "sk_test_example_secret",
    PAYSTACK_WEBHOOK_SECRET: "whsec_test_signing_secret",
    PAYSTACK_CALLBACK_URL: "https://example.com/pay/result",
    PAYSTACK_ENABLED_CURRENCIES: "NGN",
  });
  return new PaystackPaymentProvider(config, pino({ level: "silent" }));
}

type CapturedRequest = { url: string; method: string; body: Record<string, unknown> | null };

function mockPaystackFetch(
  t: { after: (fn: () => void) => void },
  handler: (request: CapturedRequest) => Record<string, unknown>,
) {
  const captured: CapturedRequest[] = [];
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    const request = { url, method, body };
    captured.push(request);
    const payload = handler(request);
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  return captured;
}

test("transaction initialization sends the merchant amount and subaccount, never a fee or percentage_charge", async (t) => {
  const captured = mockPaystackFetch(t, () => ({
    status: true,
    data: {
      authorization_url: "https://checkout.paystack.com/test-session",
      reference: "shx_test_reference",
    },
  }));

  const provider = testProvider();
  const initialized = await provider.initializePayment({
    reference: "shx_test_reference",
    amountMinor: 5000,
    currency: "NGN",
    description: "Test payment",
    customerEmail: "buyer@example.com",
    successUrl: "https://example.com/pay/result",
    cancelUrl: "https://example.com/pay/result",
    subaccountCode: "ACCT_test_split_1",
  });

  assert.equal(initialized.checkoutUrl, "https://checkout.paystack.com/test-session");
  assert.equal(captured.length, 1);
  assert.match(captured[0]!.url, /\/transaction\/initialize$/);
  const body = captured[0]!.body!;
  assert.equal(body.subaccount, "ACCT_test_split_1");
  // `bearer` only selects main account vs subaccount; the customer-paid fee
  // comes from the Paystack account's dashboard setting, so SHONAX sends the
  // merchant amount and no fee of its own.
  assert.equal(body.bearer, "account");
  assert.equal(body.amount, 5000);
  assert.ok(!("transaction_charge" in body));
  assert.equal(body.currency, "NGN");
  assert.equal(body.reference, "shx_test_reference");
  assert.ok(!("percentage_charge" in body));
  assert.match(String(body.callback_url), /reference=shx_test_reference/);
  // Bank transfer (temporary virtual account) must be explicitly
  // requested; Paystack's default channel set omits it.
  assert.deepEqual(body.channels, ["card", "ussd", "bank_transfer"]);
});

test("transaction initialization rejects non-NGN currencies before calling Paystack", async (t) => {
  const captured = mockPaystackFetch(t, () => ({
    status: true,
    data: {
      authorization_url: "https://checkout.paystack.com/test-session-usd",
      reference: "shx_test_reference_usd",
    },
  }));

  const provider = testProvider();
  await assert.rejects(
    () =>
      provider.initializePayment({
        reference: "shx_test_reference_usd",
        amountMinor: 2000,
        currency: "USD",
        description: "Test payment",
        customerEmail: "buyer@example.com",
        successUrl: "https://example.com/pay/result",
        cancelUrl: "https://example.com/pay/result",
        subaccountCode: "ACCT_test_split_1",
      }),
    /Nigerian Naira/,
  );

  // Nothing reached Paystack.
  assert.equal(captured.length, 0);
});

test("subaccount creation posts percentage_charge to /subaccount and returns the ACCT code", async (t) => {
  const captured = mockPaystackFetch(t, (request) => {
    if (request.url.includes("/bank?")) {
      return {
        status: true,
        data: [{ name: "Test Bank", code: "999" }],
      };
    }
    return {
      status: true,
      data: { id: 424242, subaccount_code: "ACCT_test_split_1" },
    };
  });

  const provider = testProvider();
  const result = await provider.createPaystackSubaccount(
    "owner-1",
    "Test Bank",
    "Test Merchant",
    "0123456789",
  );

  assert.equal(result.success, true);
  assert.equal(result.subaccountCode, "ACCT_test_split_1");

  const create = captured.find((entry) => entry.url.includes("/subaccount"));
  assert.ok(create);
  assert.match(create!.url, /\/subaccount$/);
  assert.equal(create!.method, "POST");
  assert.equal(create!.body!.percentage_charge, 1);
  assert.equal(create!.body!.settlement_bank, "999");
  assert.equal(create!.body!.business_name, "Test Merchant");
  assert.equal(create!.body!.account_number, "0123456789");
});

test("bank resolution uses GET /bank/resolve with the resolved bank code", async (t) => {
  const captured = mockPaystackFetch(t, (request) => {
    if (request.url.includes("/bank?")) {
      return {
        status: true,
        data: [{ name: "Test Bank", code: "999" }],
      };
    }
    return {
      status: true,
      data: { account_number: "0123456789", account_name: "Test Merchant" },
    };
  });

  const provider = testProvider();
  const result = await provider.resolveBankAccount(
    "owner-1",
    "Test Bank",
    "0123456789",
  );

  assert.equal(result.success, true);
  assert.equal(result.verifiedAccountName, "Test Merchant");
  const resolve = captured.find((entry) => entry.url.includes("/bank/resolve"));
  assert.ok(resolve);
  assert.match(resolve!.url, /account_number=0123456789/);
  assert.match(resolve!.url, /bank_code=999/);
});

test("subaccount update uses PUT with bank_code, then re-fetches and verifies", async (t) => {
  const captured = mockPaystackFetch(t, (request) => {
    if (request.url.includes("/bank?")) {
      return { status: true, data: [{ name: "Test Bank", code: "999" }] };
    }
    if (request.method === "PUT") {
      return { status: true, data: { subaccount_code: "ACCT_test_split_1" } };
    }
    return {
      status: true,
      data: {
        subaccount_code: "ACCT_test_split_1",
        account_number: "0123456789",
        settlement_bank: "Test Bank",
      },
    };
  });

  const provider = testProvider();
  const result = await provider.updatePaystackSubaccount({
    subaccountCode: "ACCT_test_split_1",
    bankName: "Test Bank",
    accountName: "Test Merchant",
    accountNumber: "0123456789",
    percentageCharge: 1,
  });

  assert.equal(result.success, true);
  assert.equal(result.verifiedAccountNumber, "0123456789");
  const put = captured.find((entry) => entry.method === "PUT");
  assert.ok(put);
  assert.match(put!.url, /\/subaccount\/ACCT_test_split_1$/);
  assert.equal(put!.body!.bank_code, "999");
  assert.equal(put!.body!.account_number, "0123456789");
  assert.equal(put!.body!.percentage_charge, 1);
  // A read-back is required before success is reported.
  assert.ok(captured.some((entry) => entry.method === "GET" && entry.url.includes("/subaccount/ACCT_test_split_1")));
});

test("subaccount update reports failure when the provider read-back still has the old account", async (t) => {
  mockPaystackFetch(t, (request) => {
    if (request.url.includes("/bank?")) {
      return { status: true, data: [{ name: "Test Bank", code: "999" }] };
    }
    if (request.method === "PUT") {
      return { status: true, data: { subaccount_code: "ACCT_test_split_1" } };
    }
    return {
      status: true,
      data: {
        subaccount_code: "ACCT_test_split_1",
        account_number: "0000000000",
        settlement_bank: "Test Bank",
      },
    };
  });

  const provider = testProvider();
  const result = await provider.updatePaystackSubaccount({
    subaccountCode: "ACCT_test_split_1",
    bankName: "Test Bank",
    accountName: "Test Merchant",
    accountNumber: "0123456789",
  });

  assert.equal(result.success, false);
  assert.match(String(result.error), /did not confirm/i);
});

test("settlement list sends the merchant subaccount filter and maps records", async (t) => {
  const captured = mockPaystackFetch(t, (request) => {
    const url = new URL(request.url);
    // Emulate Paystack's filtering contract: only the requested subaccount's
    // settlements are returned when the filter is present and correct.
    if (url.searchParams.get("subaccount") !== "ACCT_test_merchant") {
      return { status: true, data: [], meta: { page: 1, pageCount: 1 } };
    }
    return {
      status: true,
      data: [
        {
          id: 3090024,
          status: "SUCCESS",
          currency: "ngn",
          total_amount: 10000,
          effective_amount: 9900,
          settlement_date: "2026-12-20T00:00:00.000Z",
          createdAt: "2026-12-20T01:00:00.000Z",
          updatedAt: "2026-12-20T02:00:00.000Z",
        },
      ],
      meta: { page: 1, pageCount: 1 },
    };
  });

  const provider = testProvider();
  const result = await provider.listSettlements!({
    subaccountCode: "ACCT_test_merchant",
    status: "success",
    from: "2026-12-01T00:00:00.000Z",
    to: "2026-12-25T00:00:00.000Z",
    perPage: 50,
    page: 2,
  });

  assert.equal(result.success, true);
  assert.equal(result.settlements!.length, 1);
  const settlement = result.settlements![0]!;
  assert.equal(settlement.id, "3090024");
  assert.equal(settlement.status, "success");
  assert.equal(settlement.currency, "NGN");
  assert.equal(settlement.totalAmountMinor, 10000);
  assert.equal(settlement.effectiveAmountMinor, 9900);

  assert.equal(captured.length, 1);
  assert.equal(captured[0]!.method, "GET");
  const sent = new URL(captured[0]!.url);
  assert.equal(sent.pathname, "/settlement");
  assert.equal(sent.searchParams.get("subaccount"), "ACCT_test_merchant");
  assert.equal(sent.searchParams.get("status"), "success");
  assert.equal(sent.searchParams.get("from"), "2026-12-01T00:00:00.000Z");
  assert.equal(sent.searchParams.get("to"), "2026-12-25T00:00:00.000Z");
  assert.equal(sent.searchParams.get("perPage"), "50");
  assert.equal(sent.searchParams.get("page"), "2");
});

test("settlement transactions are read by settlement id with pagination", async (t) => {
  const captured = mockPaystackFetch(t, () => ({
    status: true,
    data: [
      {
        id: 2067030515,
        reference: "PAY-1",
        amount: 10000,
        currency: "ngn",
        status: "SUCCESS",
      },
    ],
    meta: { page: 1, pageCount: 2 },
  }));

  const provider = testProvider();
  const result = await provider.listSettlementTransactions!("3090024", {
    perPage: 100,
    page: 3,
  });

  assert.equal(result.success, true);
  assert.equal(result.pageCount, 2);
  assert.equal(result.transactions!.length, 1);
  assert.equal(result.transactions![0]!.reference, "PAY-1");
  assert.equal(result.transactions![0]!.amountMinor, 10000);
  assert.equal(result.transactions![0]!.currency, "NGN");
  assert.equal(result.transactions![0]!.status, "success");

  const sent = new URL(captured[0]!.url);
  assert.equal(sent.pathname, "/settlement/3090024/transactions");
  assert.equal(sent.searchParams.get("perPage"), "100");
  assert.equal(sent.searchParams.get("page"), "3");
});

test("settlement lookup failures degrade without throwing", async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ status: false, message: "boom" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    })) as typeof fetch;

  const provider = testProvider();
  const list = await provider.listSettlements!({
    subaccountCode: "ACCT_test_merchant",
  });
  const transactions = await provider.listSettlementTransactions!("3090024");

  assert.equal(list.success, false);
  assert.equal(transactions.success, false);
});

test("refund requests carry the deterministic SHONAX reference", async (t) => {
  const captured = mockPaystackFetch(t, () => ({
    status: true,
    data: { id: 3018284, status: "pending", reference: "rf_test_1" },
  }));

  const provider = testProvider();
  const result = await provider.refund({
    providerPaymentId: "shx_ref_1",
    amountMinor: 5000,
    currency: "NGN",
    reason: "Customer request",
    reference: "rf_test_1",
  });

  assert.equal(result.providerRefundId, "3018284");
  assert.equal(result.reference, "rf_test_1");
  assert.equal(captured[0]!.body!.reference, "rf_test_1");
});

test("refund statuses map processed to success and keep in-flight states pending", async () => {
  const { mapPaystackRefundStatus } = await import(
    "../../src/server/payments/paystack-provider.js"
  );
  assert.equal(mapPaystackRefundStatus("processed"), "succeeded");
  assert.equal(mapPaystackRefundStatus("pending"), "pending");
  assert.equal(mapPaystackRefundStatus("processing"), "pending");
  assert.equal(mapPaystackRefundStatus("needs-attention"), "pending");
  assert.equal(mapPaystackRefundStatus("failed"), "failed");
  assert.equal(mapPaystackRefundStatus("reversed"), "cancelled");
});
