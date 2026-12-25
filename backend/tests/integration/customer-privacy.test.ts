import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const customerHeaders = { Authorization: "Bearer customer-token" };
const adminHeaders = { Authorization: "Bearer admin-token" };

test("public health reveals no internal configuration", async () => {
  const { app } = createTestContext();

  const response = await request(app).get("/api/v1/health");

  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, "ok");
  assert.equal(response.body.data.config, undefined);
  const serialized = JSON.stringify(response.body).toLowerCase();
  assert.ok(!serialized.includes("paystack"));
  assert.ok(!serialized.includes("supabase"));
  assert.ok(!serialized.includes("stripe"));
  assert.ok(!serialized.includes("bucket"));
});

test("detailed health requires an administrator", async () => {
  const { app } = createTestContext();

  const anonymous = await request(app).get("/api/v1/health/details");
  assert.equal(anonymous.status, 401);

  const customer = await request(app)
    .get("/api/v1/health/details")
    .set(customerHeaders);
  assert.equal(customer.status, 403);

  const admin = await request(app)
    .get("/api/v1/health/details")
    .set(adminHeaders);
  assert.equal(admin.status, 200);
  assert.ok(admin.body.data.config);
});

test("API documentation is disabled by default and admin-only when explicitly enabled", async () => {
  // Secure default: docs are not exposed unless explicitly enabled.
  const disabled = createTestContext();
  const disabledResponse = await request(disabled.app).get("/api/v1/docs");
  assert.equal(disabledResponse.status, 404);

  const { app } = createTestContext({ env: { ENABLE_API_DOCS: "true" } });

  const anonymous = await request(app).get("/api/v1/docs");
  assert.equal(anonymous.status, 401);

  const customer = await request(app).get("/api/v1/docs").set(customerHeaders);
  assert.equal(customer.status, 403);

  const admin = await request(app).get("/api/v1/docs").set(adminHeaders);
  assert.equal(admin.status, 200);
  assert.match(admin.text ?? JSON.stringify(admin.body), /SHONAX API/);

  const openapi = await request(app)
    .get("/api/v1/openapi.json")
    .set(adminHeaders);
  assert.equal(openapi.status, 200);
  assert.ok(!JSON.stringify(openapi.body).includes("Supabase"));

  // The guard must be scoped to the docs routes: ordinary authenticated
  // traffic still flows through the same router stack.
  const probe = await request(app)
    .get("/api/v1/account/payout-account")
    .set(customerHeaders);
  assert.equal(probe.status, 200);
});

test("customer payout responses never include internal settlement codes", async () => {
  const { app } = createTestContext({
    payoutSubaccountCode: "ACCT_internal_secret_code",
  });

  const response = await request(app)
    .get("/api/v1/account/payout-account")
    .set(customerHeaders);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.hasAccount, true);
  assert.equal(response.body.data.payout.settlementReady, true);
  assert.equal(response.body.data.payout.subaccountCode, undefined);
  assert.ok(!JSON.stringify(response.body).includes("ACCT_internal_secret_code"));
});
