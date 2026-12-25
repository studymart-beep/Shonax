import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import type { Payout } from "../../src/contracts/index.js";
import { createTestContext } from "../helpers.js";

const customerHeaders = { Authorization: "Bearer customer-token" };
const otherHeaders = { Authorization: "Bearer other-customer-token" };
const adminHeaders = { Authorization: "Bearer admin-token" };

const OWNER_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_ID = "22222222-2222-2222-2222-222222222222";

const paidPayout: Payout = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  reference: "SETTLE-NGN-1",
  amountMinor: 10_000,
  currency: "NGN",
  status: "paid",
  periodStart: "2026-12-01T00:00:00.000Z",
  periodEnd: "2026-12-07T23:59:59.999Z",
  createdAt: "2026-12-08T10:00:00.000Z",
  updatedAt: "2026-12-09T10:00:00.000Z",
  provider: "paystack",
  providerPayoutId: "TRF_test_123",
  adjustmentsMinor: -500,
  destinationBankName: "Test Bank",
  destinationAccountNumber: "****0000",
  destinationAccountName: "Test Merchant",
};

test("a merchant sees only their own payout records with bank details", async () => {
  const context = createTestContext({
    payoutSubaccountCode: "ACCT_test_merchant",
    payouts: [paidPayout],
  });

  const response = await request(context.app)
    .get("/api/v1/payouts")
    .set(customerHeaders);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.length, 1);
  const payout = response.body.data[0];
  assert.equal(payout.reference, "SETTLE-NGN-1");
  assert.equal(payout.providerPayoutId, "TRF_test_123");
  assert.equal(payout.adjustmentsMinor, -500);
  // Destination bank account is attached server-side, never in the request.
  assert.equal(payout.bankName, "Test Bank");
  assert.equal(payout.bankAccountNumber, "****0000");
  assert.equal(payout.accountName, "Test Merchant");

  // The store was scoped by the authenticated user, not a request value.
  assert.equal(context.calls.listPayouts?.[0]?.[0], OWNER_ID);

  const other = await request(context.app)
    .get("/api/v1/payouts")
    .set(otherHeaders);
  assert.equal(other.status, 200);
  assert.equal(context.calls.listPayouts?.[1]?.[0], OTHER_ID);
});

test("historical payouts never borrow the merchant's current bank account", async () => {
  const legacyPayout: Payout = {
    ...paidPayout,
    id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    reference: "SETTLE-NGN-LEGACY",
    destinationBankName: null,
    destinationAccountNumber: null,
    destinationAccountName: null,
  };
  const context = createTestContext({
    payoutSubaccountCode: "ACCT_test_merchant",
    payouts: [legacyPayout],
    payoutAccounts: {
      [OWNER_ID]: {
        bankName: "Current Bank",
        accountNumber: "****9999",
        verifiedAccountName: "Current Name",
      },
    },
  });

  const response = await request(context.app)
    .get("/api/v1/payouts")
    .set(customerHeaders);

  assert.equal(response.status, 200);
  const payout = response.body.data[0];
  // Nothing recorded at settlement time: report that, never today's account.
  assert.equal(payout.bankName, null);
  assert.equal(payout.bankAccountNumber, null);
  assert.equal(payout.accountName, null);
  assert.equal(payout.destinationRecorded, false);
});

test("the merchant payout summary is scoped to the signed-in merchant", async () => {
  const context = createTestContext({
    payoutTotals: [
      {
        currency: "NGN",
        status: "paid",
        amountMinor: 50_000,
        count: 2,
        lastPayoutAt: "2026-12-09T10:00:00.000Z",
      },
      {
        currency: "NGN",
        status: "pending",
        amountMinor: 5_000,
        count: 1,
        lastPayoutAt: "2026-12-10T10:00:00.000Z",
      },
    ],
  });

  const response = await request(context.app)
    .get("/api/v1/payouts/summary")
    .set(customerHeaders);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.totals.length, 2);
  assert.equal(response.body.data.totals[0].status, "paid");
  assert.equal(response.body.data.totals[0].amountMinor, 50_000);
});

test("payout endpoints require authentication", async () => {
  const context = createTestContext();

  const list = await request(context.app).get("/api/v1/payouts");
  assert.equal(list.status, 401);

  const summary = await request(context.app).get("/api/v1/payouts/summary");
  assert.equal(summary.status, 401);
});

test("admin payout management is admin-only and enriches merchant details", async () => {
  const context = createTestContext({
    payouts: [paidPayout],
    payoutAccounts: {
      [OWNER_ID]: {
        bankName: "Test Bank",
        accountNumber: "****0000",
        verifiedAccountName: "Test Merchant",
      },
    },
    profiles: {
      [OWNER_ID]: {
        fullName: "Test Merchant",
        email: "merchant@example.com",
        businessName: "Acme Store",
      },
    },
  });

  const denied = await request(context.app)
    .get("/api/v1/admin/settlements")
    .set(customerHeaders);
  assert.equal(denied.status, 403);

  const response = await request(context.app)
    .get("/api/v1/admin/settlements?status=paid")
    .set(adminHeaders);

  assert.equal(response.status, 200);
  const payout = response.body.data[0];
  assert.equal(payout.ownerName, "Test Merchant");
  assert.equal(payout.ownerEmail, "merchant@example.com");
  assert.equal(payout.bankName, "Test Bank");
  assert.equal(payout.bankAccountNumber, "****0000");
  assert.equal(payout.providerPayoutId, "TRF_test_123");

  const storeOptions = context.calls.adminListPayouts?.[0]?.[0] as {
    status?: string;
  };
  assert.equal(storeOptions.status, "paid");
});

test("admin payout search resolves merchant names and paginates", async () => {
  const context = createTestContext({
    payouts: [paidPayout],
    profileSearchIds: [OWNER_ID],
  });

  const response = await request(context.app)
    .get("/api/v1/admin/settlements?search=Acme&limit=10&offset=0")
    .set(adminHeaders);

  assert.equal(response.status, 200);
  assert.equal(context.calls.searchProfileIds?.[0]?.[0], "Acme");
  const storeOptions = context.calls.adminListPayouts?.[0]?.[0] as {
    ownerIds?: string[];
    limit?: number;
  };
  assert.deepEqual(storeOptions.ownerIds, [OWNER_ID]);
  assert.equal(storeOptions.limit, 10);
  assert.equal(response.body.meta.pagination.limit, 10);
});

test("the admin payout summary reports each settlement status", async () => {
  const context = createTestContext({
    adminPayoutTotals: [
      { status: "paid", amountMinor: 100_000, count: 3 },
      { status: "pending", amountMinor: 10_000, count: 1 },
      { status: "processing", amountMinor: 5_000, count: 1 },
      { status: "failed", amountMinor: 2_000, count: 1 },
    ],
  });

  const denied = await request(context.app)
    .get("/api/v1/admin/settlements/summary")
    .set(customerHeaders);
  assert.equal(denied.status, 403);

  const response = await request(context.app)
    .get("/api/v1/admin/settlements/summary")
    .set(adminHeaders);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.currency, "NGN");
  assert.equal(response.body.data.totals.length, 4);
  assert.equal(response.body.data.totals[0].status, "paid");
  assert.equal(response.body.data.totals[0].amountMinor, 100_000);
});

test("a missing payout aggregate migration degrades to an explicit null", async () => {
  const context = createTestContext({
    payoutTotals: null,
    adminPayoutTotals: null,
  });

  const merchant = await request(context.app)
    .get("/api/v1/payouts/summary")
    .set(customerHeaders);
  assert.equal(merchant.status, 200);
  assert.equal(merchant.body.data.totals, null);

  const admin = await request(context.app)
    .get("/api/v1/admin/settlements/summary")
    .set(adminHeaders);
  assert.equal(admin.status, 200);
  assert.equal(admin.body.data.totals, null);
});
