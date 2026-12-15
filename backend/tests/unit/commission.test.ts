import test from "node:test";
import assert from "node:assert/strict";
import { calculateCommissionMinor } from "../../src/server/payments/commission.js";
import { generatePaymentLinkCode, generatePaymentReference } from "../../src/server/payments/references.js";

test("commission is calculated in minor units and rounded down", () => {
  assert.equal(calculateCommissionMinor(10_000, 250), 250);
  assert.equal(calculateCommissionMinor(1_999, 250), 49);
  assert.equal(calculateCommissionMinor(5_000, 0), 0);
  assert.equal(calculateCommissionMinor(5_000, 10_000), 5_000);
});

test("commission rejects invalid amounts and rates", () => {
  assert.throws(() => calculateCommissionMinor(-1, 100));
  assert.throws(() => calculateCommissionMinor(100, -1));
  assert.throws(() => calculateCommissionMinor(100, 10_001));
  assert.throws(() => calculateCommissionMinor(10.5, 100));
});

test("payment references are opaque and URL safe", () => {
  const reference = generatePaymentReference();
  const code = generatePaymentLinkCode();
  assert.match(reference, /^shx-[a-z0-9]+-[a-f0-9]{12}$/);
  // Paystack accepts only alphanumerics and "-", "." and "=" in a reference.
  assert.match(reference, /^[A-Za-z0-9.=-]+$/);
  assert.match(code, /^lnk_[A-Za-z0-9_-]+$/);
  assert.notEqual(reference, generatePaymentReference());
});
