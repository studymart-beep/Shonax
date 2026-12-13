import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const headers = (token = "customer-token") => ({
  Authorization: `Bearer ${token}`,
});

const webhook = (app: ReturnType<typeof createTestContext>["app"]) =>
  request(app)
    .post("/api/v1/webhooks/payments/stripe")
    .set("Content-Type", "application/json")
    .set("x-test-signature", "valid-signature")
    .send({ id: "evt_test_1", type: "payment_intent.succeeded" });

test("a provider-verified payment creates one in-app notification and a confirmed email", async () => {
  const ctx = createTestContext({
    requireSignature: "valid-signature",
    emailConfigured: true,
  });

  const response = await webhook(ctx.app);
  assert.equal(response.status, 200);

  const list = await request(ctx.app)
    .get("/api/v1/account/notifications")
    .set(headers());

  assert.equal(list.status, 200);
  assert.equal(list.body.data.total, 1);
  assert.equal(list.body.data.unreadCount, 1);
  assert.equal(list.body.data.items[0].category, "payment_successful");
  assert.match(list.body.data.items[0].title, /Payment received/);
  assert.equal(list.body.data.items[0].readAt, null);

  // Email is only claimed delivered after the provider confirms it.
  // Two deliveries: the owner's notification email and the buyer's
  // payment confirmation email (queued through the same pipeline).
  assert.equal(ctx.emailProvider.sent.length, 2);
  assert.equal(ctx.deliveries.length, 2);
  const ownerDelivery = ctx.deliveries.find(
    (d) => d.recipient === "customer@example.com",
  )!;
  assert.equal(ownerDelivery.status, "delivered");
  assert.equal(ownerDelivery.providerMessageId, "re_test_1");
  assert.ok(
    ctx.deliveries.some((d) => d.recipient === "buyer@example.com"),
  );
});

test("replayed webhook events do not create duplicate notifications", async () => {
  const ctx = createTestContext({ requireSignature: "valid-signature" });

  await webhook(ctx.app);
  await webhook(ctx.app);

  // Exactly one owner in-app notification (plus the buyer's separate
  // email-only record, which never appears in the owner's centre).
  assert.equal(ctx.notifications.filter((n) => n.inApp).length, 1);
  assert.equal(ctx.notifications.length, 2);
});

test("category preferences suppress notifications without affecting payment processing", async () => {
  const ctx = createTestContext({
    requireSignature: "valid-signature",
    verifiedPayment: {
      providerPaymentId: "pi_test_123",
      status: "successful",
      providerStatus: "succeeded",
      amountMinor: 5000,
      currency: "USD",
    },
  });

  await ctx.store.updateAccountSettings(ctx.payment.ownerId, {
    notificationPreferences: { successfulPayments: false },
  });

  const response = await webhook(ctx.app);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.paymentStatus, "successful");
  assert.equal(ctx.notifications.length, 0);
  assert.equal(ctx.calls.markPaymentVerified?.length, 1);
});

test("channel preferences are honoured per user", async () => {
  const ctx = createTestContext({ requireSignature: "valid-signature" });

  await ctx.store.updateAccountSettings(ctx.payment.ownerId, {
    notificationPreferences: { email: false },
  });

  await webhook(ctx.app);

  assert.equal(ctx.notifications.length, 1);
  assert.equal(ctx.deliveries.length, 0);
});

test("an unconfigured email provider is recorded as not_configured, never delivered", async () => {
  const ctx = createTestContext({ requireSignature: "valid-signature" });

  await webhook(ctx.app);

  assert.equal(ctx.emailProvider.sent.length, 0);
  // Both the owner and buyer emails are recorded as not_configured.
  assert.equal(ctx.deliveries.length, 2);
  assert.ok(ctx.deliveries.every((d) => d.status === "not_configured"));
});

test("failed email delivery is retried with backoff and then delivered", async () => {
  const ctx = createTestContext({
    emailConfigured: true,
    emailFailures: 1,
  });

  await ctx.notificationService.notify({
    ownerId: ctx.identities["customer-token"]!.id,
    category: "account_update",
    title: "Account update",
    body: "Your account details changed.",
    dedupeKey: "test:retry",
    recipientEmail: "customer@example.com",
  });

  assert.equal(ctx.deliveries.length, 1);
  assert.equal(ctx.deliveries[0]!.status, "queued");
  assert.equal(ctx.deliveries[0]!.attempts, 1);
  assert.equal(ctx.deliveries[0]!.lastError, "email_delivery_failed");

  ctx.advanceTime(1_000);
  const processed = await ctx.notificationService.processDueDeliveries();
  assert.equal(processed, 1);
  assert.equal(ctx.deliveries[0]!.status, "delivered");
  assert.equal(ctx.deliveries[0]!.attempts, 2);
  assert.equal(ctx.emailProvider.sent.length, 1);
});

test("delivery retries stop at maxAttempts and stay failed", async () => {
  const ctx = createTestContext({
    emailConfigured: true,
    emailFailures: 3,
  });

  await ctx.notificationService.notify({
    ownerId: ctx.identities["customer-token"]!.id,
    category: "account_update",
    title: "Account update",
    body: "Your account details changed.",
    dedupeKey: "test:exhausted",
    recipientEmail: "customer@example.com",
  });

  ctx.advanceTime(1_000);
  await ctx.notificationService.processDueDeliveries();
  ctx.advanceTime(2_000);
  await ctx.notificationService.processDueDeliveries();

  assert.equal(ctx.deliveries[0]!.status, "failed");
  assert.equal(ctx.deliveries[0]!.attempts, 3);
  assert.equal(ctx.emailProvider.sent.length, 0);
});

test("notification dedupe keys make creation idempotent", async () => {
  const ctx = createTestContext();
  const ownerId = ctx.identities["customer-token"]!.id;

  const first = await ctx.notificationService.notify({
    ownerId,
    category: "account_update",
    title: "Profile updated",
    body: "Your profile changed.",
    dedupeKey: "test:dedupe",
  });
  const second = await ctx.notificationService.notify({
    ownerId,
    category: "account_update",
    title: "Profile updated",
    body: "Your profile changed.",
    dedupeKey: "test:dedupe",
  });

  assert.equal(first, "created");
  assert.equal(second, "duplicate");
  assert.equal(ctx.notifications.length, 1);
});

test("notifications are scoped to their owner", async () => {
  const ctx = createTestContext({ requireSignature: "valid-signature" });
  await webhook(ctx.app);

  const otherList = await request(ctx.app)
    .get("/api/v1/account/notifications")
    .set(headers("other-customer-token"));

  assert.equal(otherList.status, 200);
  assert.equal(otherList.body.data.total, 0);
  assert.equal(otherList.body.data.unreadCount, 0);

  const notificationId = ctx.notifications[0]!.id;
  const otherRead = await request(ctx.app)
    .post(`/api/v1/account/notifications/${notificationId}/read`)
    .set(headers("other-customer-token"));

  assert.equal(otherRead.status, 404);
  assert.equal(ctx.notifications[0]!.readAt, null);
});

test("owners can mark one or all notifications read", async () => {
  const ctx = createTestContext();
  const ownerId = ctx.identities["customer-token"]!.id;

  for (const key of ["one", "two"]) {
    await ctx.notificationService.notify({
      ownerId,
      category: "account_update",
      title: `Update ${key}`,
      body: "Body",
      dedupeKey: `test:read:${key}`,
    });
  }

  const firstId = ctx.notifications[0]!.id;
  const read = await request(ctx.app)
    .post(`/api/v1/account/notifications/${firstId}/read`)
    .set(headers());
  assert.equal(read.status, 200);

  let list = await request(ctx.app)
    .get("/api/v1/account/notifications")
    .set(headers());
  assert.equal(list.body.data.unreadCount, 1);

  const readAll = await request(ctx.app)
    .post("/api/v1/account/notifications/read-all")
    .set(headers());
  assert.equal(readAll.status, 200);
  assert.equal(readAll.body.data.updated, 1);

  list = await request(ctx.app)
    .get("/api/v1/account/notifications")
    .set(headers());
  assert.equal(list.body.data.unreadCount, 0);
});

test("notification endpoints require authentication", async () => {
  const ctx = createTestContext();

  const list = await request(ctx.app).get("/api/v1/account/notifications");
  const readAll = await request(ctx.app).post(
    "/api/v1/account/notifications/read-all",
  );

  assert.equal(list.status, 401);
  assert.equal(readAll.status, 401);
});
