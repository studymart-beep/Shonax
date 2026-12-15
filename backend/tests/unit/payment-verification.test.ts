import test from "node:test";
import assert from "node:assert/strict";
import { verifiedAtForStatus } from "../../src/server/data/payment-verification.js";

const NOW = "2026-12-15T10:00:00.000Z";

test("a successful verification records its timestamp", () => {
  assert.equal(verifiedAtForStatus("successful", NOW), NOW);
});

test("refund and dispute statuses keep the original verified timestamp", () => {
  // undefined means the store leaves payments.verified_at untouched.
  assert.equal(verifiedAtForStatus("refunded", NOW), undefined);
  assert.equal(verifiedAtForStatus("partially_refunded", NOW), undefined);
  assert.equal(verifiedAtForStatus("disputed", NOW), undefined);
});

test("non-verified statuses clear the timestamp", () => {
  for (const status of [
    "pending",
    "processing",
    "requires_action",
    "failed",
    "cancelled",
  ] as const) {
    assert.equal(verifiedAtForStatus(status, NOW), null);
  }
});
