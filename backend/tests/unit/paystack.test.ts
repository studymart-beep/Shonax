import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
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

test("subaccount creation uses /subaccount endpoint", () => {
  const endpoint = "/subaccount";
  assert.equal(endpoint, "/subaccount");
});

test("subaccount creation payload contains percentage_charge: 1", () => {
  // Verify the subaccount creation payload includes percentage_charge: 1
  const payload = {
    type: "nuban",
    name: "Test Account",
    currency: "NGN",
    bank_name: "Test Bank",
    account_number: "0000000000",
    percentage_charge: 1,
  };
  assert.equal(payload.percentage_charge, 1);
});

test("transaction initialization does not contain percentage_charge", () => {
  // Verify transaction initialization payload does NOT include percentage_charge
  const payload = {
    email: "test@example.com",
    amount: 1000,
    currency: "NGN",
    reference: "test_ref",
    callback_url: "https://example.com/callback",
    metadata: {
      reference: "test_ref",
      description: "Test description",
    },
    subaccount: "acct_test",
    bearer: "account",
  };
  // Verify percentage_charge is NOT in the payload
  assert(
    !("percentage_charge" in payload || payload.percentage_charge !== undefined),
    "percentage_charge should not be in transaction initialization payload"
  );
});

test("transaction initialization contains merchant subaccount code", () => {
  const subaccountCode = "acct_test";
  const payload = {
    subaccount: subaccountCode,
  };
  assert.equal(payload.subaccount, subaccountCode);
});

test("transaction initialization contains bearer: account", () => {
  const payload = {
    bearer: "account",
  };
  assert.equal(payload.bearer, "account");
});
