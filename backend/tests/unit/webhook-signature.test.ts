import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyStripeSignature } from "../../src/server/payments/stripe-provider.js";

function sign(payload: string, secret: string, timestamp: number): string {
  const digest = createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

test("valid Stripe webhook signatures pass", () => {
  const body = Buffer.from('{"id":"evt_1","type":"payment_intent.succeeded"}');
  const timestamp = 1_800_000_000;
  const header = sign(body.toString("utf8"), "whsec_test", timestamp);
  assert.equal(
    verifyStripeSignature(body, header, "whsec_test", timestamp),
    true,
  );
});

test("tampered payloads are rejected", () => {
  const body = Buffer.from('{"id":"evt_1"}');
  const timestamp = 1_800_000_000;
  const header = sign(body.toString("utf8"), "whsec_test", timestamp);
  assert.equal(
    verifyStripeSignature(
      Buffer.from('{"id":"evt_2"}'),
      header,
      "whsec_test",
      timestamp,
    ),
    false,
  );
});

test("wrong secrets and stale timestamps are rejected", () => {
  const body = Buffer.from('{"id":"evt_1"}');
  const timestamp = 1_800_000_000;
  const header = sign(body.toString("utf8"), "whsec_test", timestamp);
  assert.equal(
    verifyStripeSignature(body, header, "whsec_other", timestamp),
    false,
  );
  assert.equal(
    verifyStripeSignature(body, header, "whsec_test", timestamp + 301),
    false,
  );
});

test("missing or malformed signature headers are rejected", () => {
  const body = Buffer.from("{}");
  assert.equal(verifyStripeSignature(body, "v1=abc", "whsec", 1), false);
  assert.equal(verifyStripeSignature(body, "", "whsec", 1), false);
});
