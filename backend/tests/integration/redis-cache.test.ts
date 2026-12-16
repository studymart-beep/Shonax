import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";
import {
  configureMemoryCacheForTests,
  resetCache,
} from "../../src/server/cache/index.js";

const customerHeaders = { Authorization: "Bearer customer-token" };

test("payment link listings are cached and invalidated by a write", async () => {
  configureMemoryCacheForTests();

  try {
    const context = createTestContext();

    const first = await request(context.app)
      .get("/api/v1/payment-links")
      .set(customerHeaders);
    const second = await request(context.app)
      .get("/api/v1/payment-links")
      .set(customerHeaders);

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    // One database load serves both reads.
    assert.equal(context.calls.listPaymentLinks?.length, 1);

    const created = await request(context.app)
      .post("/api/v1/payment-links")
      .set(customerHeaders)
      .send({ title: "New link", amountMinor: 5_000, currency: "NGN" });
    assert.equal(created.status, 201);

    await request(context.app)
      .get("/api/v1/payment-links")
      .set(customerHeaders);
    // The write invalidated the merchant scope, so the next read reloads.
    assert.equal(context.calls.listPaymentLinks?.length, 2);
  } finally {
    resetCache();
  }
});

test("different merchants never share a payment-link cache entry", async () => {
  configureMemoryCacheForTests();

  try {
    const context = createTestContext();
    await request(context.app)
      .get("/api/v1/payment-links")
      .set(customerHeaders);
    await request(context.app)
      .get("/api/v1/payment-links")
      .set({ Authorization: "Bearer other-customer-token" });

    assert.equal(context.calls.listPaymentLinks?.length, 2);
    assert.equal(
      context.calls.listPaymentLinks?.[0]?.[0],
      "11111111-1111-1111-1111-111111111111",
    );
    assert.equal(
      context.calls.listPaymentLinks?.[1]?.[0],
      "22222222-2222-2222-2222-222222222222",
    );
  } finally {
    resetCache();
  }
});
