import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";

const adminHeaders = { Authorization: "Bearer admin-token" };
const customerHeaders = { Authorization: "Bearer customer-token" };

async function seed(context: ReturnType<typeof createTestContext>) {
  return context.store.createAdminNotification({
    category: "payout",
    title: "Payout settled",
    body: "Test Merchant received ₦99.00.",
    dedupeKey: "admin:payout-settled:payout-1",
    metadata: {
      merchantId: "11111111-1111-1111-1111-111111111111",
      merchantName: "Test Merchant",
      amountMinor: 9_900,
      currency: "NGN",
      paymentReference: "PAY-1",
      settlementReference: "3090024",
      settlementDate: "2026-12-20T00:00:00.000Z",
      status: "paid",
    },
  });
}

test("admin notifications are admin-only", async () => {
  const context = createTestContext();

  assert.equal(
    (await request(context.app).get("/api/v1/admin/notifications")).status,
    401,
  );
  assert.equal(
    (
      await request(context.app)
        .get("/api/v1/admin/notifications")
        .set(customerHeaders)
    ).status,
    403,
  );
  assert.equal(
    (
      await request(context.app)
        .post("/api/v1/admin/notifications/read-all")
        .set(customerHeaders)
    ).status,
    403,
  );
});

test("a settlement notification is listed with all required details", async () => {
  const context = createTestContext();
  const created = await seed(context);
  assert.equal(created.created, true);

  const response = await request(context.app)
    .get("/api/v1/admin/notifications")
    .set(adminHeaders);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.unreadCount, 1);
  assert.equal(response.body.data.total, 1);
  const item = response.body.data.items[0];
  assert.equal(item.title, "Payout settled");
  assert.equal(item.metadata.merchantName, "Test Merchant");
  assert.equal(item.metadata.amountMinor, 9_900);
  assert.equal(item.metadata.currency, "NGN");
  assert.equal(item.metadata.paymentReference, "PAY-1");
  assert.equal(item.metadata.settlementReference, "3090024");
  assert.equal(item.readAt, null);
});

test("replayed settlements cannot create a duplicate admin notification", async () => {
  const context = createTestContext();
  await seed(context);
  const duplicate = await seed(context);

  assert.equal(duplicate.created, false);
  const response = await request(context.app)
    .get("/api/v1/admin/notifications")
    .set(adminHeaders);
  assert.equal(response.body.data.total, 1);
  assert.equal(response.body.data.unreadCount, 1);
});

test("admin notifications can be marked read individually or all at once", async () => {
  const context = createTestContext();
  const created = await seed(context);

  const read = await request(context.app)
    .post(`/api/v1/admin/notifications/${created.id}/read`)
    .set(adminHeaders);
  assert.equal(read.status, 200);
  assert.equal(read.body.data.read, true);

  let count = await request(context.app)
    .get("/api/v1/admin/notifications/unread-count")
    .set(adminHeaders);
  assert.equal(count.body.data.unreadCount, 0);

  await context.store.createAdminNotification({
    category: "payout",
    title: "Payout settled",
    body: "Another merchant received ₦10.00.",
    dedupeKey: "admin:payout-settled:payout-2",
    metadata: { merchantName: "Another Merchant" },
  });

  const all = await request(context.app)
    .post("/api/v1/admin/notifications/read-all")
    .set(adminHeaders);
  assert.equal(all.status, 200);
  assert.equal(all.body.data.updated, 1);

  count = await request(context.app)
    .get("/api/v1/admin/notifications/unread-count")
    .set(adminHeaders);
  assert.equal(count.body.data.unreadCount, 0);
});

test("invalid notification ids and unauthenticated reconciliation are rejected", async () => {
  const context = createTestContext();

  const invalid = await request(context.app)
    .post("/api/v1/admin/notifications/not-a-uuid/read")
    .set(adminHeaders);
  assert.equal(invalid.status, 400);

  const missing = await request(context.app)
    .post("/api/v1/admin/notifications/91000000-0000-4000-8000-000000000999/read")
    .set(adminHeaders);
  assert.equal(missing.status, 200);
  assert.equal(missing.body.data.read, false);

  // The reconciliation trigger is admin-only and unavailable without the
  // settlement service configured (never a live transfer).
  assert.equal(
    (
      await request(context.app)
        .post("/api/v1/admin/settlements/reconcile")
        .set(customerHeaders)
    ).status,
    403,
  );
  const unavailable = await request(context.app)
    .post("/api/v1/admin/settlements/reconcile")
    .set(adminHeaders);
  assert.equal(unavailable.status, 503);
});

test("only unread admin notifications can be filtered", async () => {
  const context = createTestContext();
  const created = await seed(context);
  await context.store.markAdminNotificationRead(created.id);

  const unread = await request(context.app)
    .get("/api/v1/admin/notifications?status=unread")
    .set(adminHeaders);
  assert.equal(unread.status, 200);
  assert.equal(unread.body.data.items.length, 0);

  const all = await request(context.app)
    .get("/api/v1/admin/notifications")
    .set(adminHeaders);
  assert.equal(all.body.data.items.length, 1);
});
