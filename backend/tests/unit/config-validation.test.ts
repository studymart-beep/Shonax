import test from "node:test";
import assert from "node:assert/strict";
import { ConfigurationError, loadConfig } from "../../src/server/config.js";
import {
  paymentLinkCreateSchema,
  checkoutSchema,
  paginationSchema,
} from "../../src/server/routes/schemas.js";

test("production configuration refuses to start without secrets", () => {
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "production",
        CORS_ORIGINS: "https://shonax.com",
      }),
    ConfigurationError,
  );
});

test("wildcard and pathful CORS origins are rejected", () => {
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "test",
        CORS_ORIGINS: "*",
      }),
    ConfigurationError,
  );
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "test",
        CORS_ORIGINS: "https://shonax.com/app",
      }),
    ConfigurationError,
  );
});

test("Redis configuration only accepts redis:// or rediss:// URLs", () => {
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "test",
        REDIS_URL: "https://cache.example.com",
      }),
    ConfigurationError,
  );

  const tls = loadConfig({
    NODE_ENV: "test",
    REDIS_URL: "rediss://cache.example.com:6379",
  });
  assert.equal(tls.cache.enabled, true);
  assert.equal(tls.cache.redisUrl, "rediss://cache.example.com:6379");

  const plain = loadConfig({ NODE_ENV: "test" });
  assert.equal(plain.cache.enabled, true);
  assert.equal(plain.cache.redisUrl, null);
});

test("payment link validation rejects zero amounts and forged success status", () => {
  assert.equal(
    paymentLinkCreateSchema.safeParse({
      title: "Invoice",
      amountMinor: 0,
      currency: "NGN",
    }).success,
    false,
  );

  assert.equal(
    paymentLinkCreateSchema.safeParse({
      title: "Invoice",
      amountMinor: 1000,
      currency: "NGN",
      status: "successful",
    }).success,
    false,
  );

  assert.equal(
    paymentLinkCreateSchema.safeParse({
      title: "Invoice",
      amountMinor: 1000,
      currency: "ngn",
    }).success,
    true,
  );

  // SHONAX is Naira-only: foreign pricing currencies are rejected.
  assert.equal(
    paymentLinkCreateSchema.safeParse({
      title: "Invoice",
      amountMinor: 1000,
      currency: "USD",
    }).success,
    false,
  );
});

test("checkout validation requires a real email", () => {
  const base = {
    currency: "NGN",
    fxQuoteId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  };
  assert.equal(
    checkoutSchema.safeParse({ ...base, name: "A", email: "not-an-email" }).success,
    false,
  );
  assert.equal(
    checkoutSchema.safeParse({ ...base, name: "A", email: "a@example.com" }).success,
    true,
  );
  assert.equal(
    checkoutSchema.safeParse({
      ...base,
      currency: "USD",
      name: "A",
      email: "a@example.com",
    }).success,
    false,
  );
});

test("pagination is bounded", () => {
  assert.equal(paginationSchema.safeParse({ limit: "1000" }).success, false);
  assert.equal(paginationSchema.safeParse({ limit: "25" }).success, true);
});
