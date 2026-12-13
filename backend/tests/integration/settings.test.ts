import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const privateHeaders = (token = "customer-token") => ({
  Authorization: `Bearer ${token}`,
});

test("account settings expose persisted notification preferences", async () => {
  const { app } = createTestContext();

  const response = await request(app)
    .get("/api/v1/account/settings")
    .set(privateHeaders());

  assert.equal(response.status, 200);
  assert.equal(response.body.data.payoutCurrency, "USD");
  assert.equal(response.body.data.timezone, "UTC");
  assert.equal(response.body.data.notificationsEnabled, true);
  assert.deepEqual(response.body.data.notificationPreferences, {
    successfulPayments: true,
    failedPayments: true,
    pendingPayments: true,
    accountUpdates: true,
    securityAlerts: true,
    email: true,
    inApp: true,
  });
});

test("account settings persist currency, timezone and notification preferences", async () => {
  const { app, calls } = createTestContext();

  const response = await request(app)
    .patch("/api/v1/account/settings")
    .set(privateHeaders())
    .send({
      payoutCurrency: "NGN",
      timezone: "Africa/Lagos",
      notificationsEnabled: false,
      notificationPreferences: {
        successfulPayments: false,
        failedPayments: true,
        email: false,
      },
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.payoutCurrency, "NGN");
  assert.equal(response.body.data.timezone, "Africa/Lagos");
  assert.equal(response.body.data.notificationsEnabled, false);
  assert.equal(
    response.body.data.notificationPreferences.successfulPayments,
    false,
  );
  assert.equal(response.body.data.notificationPreferences.failedPayments, true);
  assert.equal(response.body.data.notificationPreferences.email, false);
  assert.equal(response.body.data.notificationPreferences.inApp, true);

  assert.equal(calls.updateAccountSettings?.length, 1);
  assert.equal(calls.audit?.length, 1);
});

test("account settings reject invalid preference payloads", async () => {
  const { app, calls } = createTestContext();

  const response = await request(app)
    .patch("/api/v1/account/settings")
    .set(privateHeaders())
    .send({ notificationPreferences: { email: "yes" } });

  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, "validation_error");
  assert.equal(calls.updateAccountSettings, undefined);
});

test("payout account endpoint returns an explicit empty state", async () => {
  const { app } = createTestContext();

  const response = await request(app)
    .get("/api/v1/account/payout-account")
    .set(privateHeaders());

  assert.equal(response.status, 200);
  assert.equal(response.body.data.hasAccount, false);
  assert.equal(response.body.data.payout, null);
});

test("settings endpoints require authentication", async () => {
  const { app } = createTestContext();

  const settings = await request(app).get("/api/v1/account/settings");
  const payout = await request(app).get("/api/v1/account/payout-account");

  assert.equal(settings.status, 401);
  assert.equal(payout.status, 401);
});
