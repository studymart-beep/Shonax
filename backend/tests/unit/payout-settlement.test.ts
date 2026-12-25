import test from "node:test";
import assert from "node:assert/strict";
import pino from "pino";
import type { Payout, PayoutAccount } from "../../src/contracts/index.js";
import type {
  AuditInput,
  CreateAdminNotificationInput,
  MarkPayoutSettledInput,
  PendingPayoutRecord,
} from "../../src/server/data/types.js";
import {
  PayoutSettlementService,
  formatPayoutAmount,
  type PayoutSettlementNotifier,
  type PayoutSettlementStore,
} from "../../src/server/payments/payout-settlement.js";
import type {
  PayoutSettlementProvider,
  ProviderSettlement,
  ProviderSettlementTransaction,
} from "../../src/server/payments/provider.js";

const OWNER = "11111111-1111-1111-1111-111111111111";
const OTHER_OWNER = "22222222-2222-2222-2222-222222222222";
const logger = pino({ level: "silent" });

function payout(overrides: Partial<Payout> = {}): Payout {
  return {
    id: "payout-1",
    reference: "po_PAY-1",
    amountMinor: 9_900,
    currency: "NGN",
    status: "pending",
    periodStart: null,
    periodEnd: null,
    createdAt: "2026-12-18T08:00:00.000Z",
    updatedAt: "2026-12-18T08:00:00.000Z",
    ...overrides,
  };
}

function account(): PayoutAccount {
  return {
    id: "account-1",
    bankName: "Test Bank",
    accountNumber: "****0000",
    verifiedAccountName: "Test Merchant",
    subaccountCode: "ACCT_test_1",
    settlementReady: true,
    createdAt: null,
    updatedAt: null,
  };
}

function settlement(overrides: Partial<ProviderSettlement> = {}): ProviderSettlement {
  return {
    id: "3090024",
    status: "success",
    currency: "NGN",
    totalAmountMinor: 10_000,
    effectiveAmountMinor: 9_900,
    settlementDate: "2026-12-20T00:00:00.000Z",
    createdAt: "2026-12-20T01:00:00.000Z",
    updatedAt: "2026-12-20T02:00:00.000Z",
    ...overrides,
  };
}

function settlementTransaction(
  overrides: Partial<ProviderSettlementTransaction> = {},
): ProviderSettlementTransaction {
  return {
    id: "2067030515",
    reference: "PAY-1",
    amountMinor: 10_000,
    currency: "NGN",
    status: "success",
    ...overrides,
  };
}

function createStore(rows: Payout[], promoteToPaid = true) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const marks: MarkPayoutSettledInput[] = [];
  const audits: AuditInput[] = [];
  const adminNotifications: CreateAdminNotificationInput[] = [];
  const adminDedupe = new Set<string>();

  const store: PayoutSettlementStore = {
    listPendingPayouts: async ({ limit }): Promise<PendingPayoutRecord[]> =>
      [...byId.values()]
        .filter((row) => row.status === "pending" || row.status === "processing")
        .slice(0, limit)
        .map((row) => ({
          id: row.id,
          ownerId: OWNER,
          reference: row.reference,
          amountMinor: row.amountMinor,
          currency: row.currency,
          status: row.status as "pending" | "processing",
          createdAt: row.createdAt,
        })),
    getPayoutAccount: async () => ({ hasAccount: true, payout: account() }),
    getPayoutByOwnerReference: async (ownerId, reference) =>
      ownerId === OWNER
        ? ([...byId.values()].find((row) => row.reference === reference) ?? null)
        : null,
    markPayoutSettled: async (input) => {
      marks.push(input);
      const existing = byId.get(input.payoutId);
      if (!existing) return { outcome: "skipped", payout: null };
      if (existing.status === "paid") {
        return { outcome: "already_settled", payout: existing };
      }
      if (!promoteToPaid) {
        return { outcome: "skipped", payout: existing };
      }
      const updated: Payout = {
        ...existing,
        status: "paid",
        settlementReference: input.settlementReference,
        settledAt: input.settledAt,
        updatedAt: input.settledAt,
      };
      byId.set(updated.id, updated);
      return { outcome: "updated", payout: updated };
    },
    getProfile: async () => ({ fullName: "Test Merchant" }),
    audit: async (input) => {
      audits.push(input);
    },
    createAdminNotification: async (input) => {
      if (adminDedupe.has(input.dedupeKey)) {
        return { id: "admin-existing", created: false };
      }
      adminDedupe.add(input.dedupeKey);
      adminNotifications.push(input);
      return { id: `admin-${adminNotifications.length}`, created: true };
    },
  };

  return { store, marks, audits, adminNotifications };
}

function createNotifier() {
  const sent: {
    ownerId: string;
    title: string;
    body: string;
    dedupeKey: string;
    metadata?: Record<string, unknown>;
  }[] = [];
  const seen = new Set<string>();

  const notifier: PayoutSettlementNotifier = {
    accountEvent: async (ownerId, input) => {
      // Emulate the notification table's dedupe key.
      if (seen.has(input.dedupeKey)) return;
      seen.add(input.dedupeKey);
      sent.push({ ownerId, ...input });
    },
  };

  return { notifier, sent };
}

function createProvider(input: {
  settlements?: ProviderSettlement[];
  transactions?: Record<string, ProviderSettlementTransaction[]>;
  fail?: boolean;
}) {
  const calls: unknown[][] = [];
  const provider: PayoutSettlementProvider = {
    name: "paystack",
    listSettlements: async (query) => {
      calls.push(["listSettlements", query]);
      if (input.fail) return { success: false, error: "provider down" };
      return { success: true, settlements: input.settlements ?? [] };
    },
    listSettlementTransactions: async (settlementId) => {
      calls.push(["listSettlementTransactions", settlementId]);
      return {
        success: true,
        transactions: input.transactions?.[settlementId] ?? [],
        pageCount: 1,
      };
    },
  };

  return { provider, calls };
}

test("a successful payment without a settlement leaves the payout pending", async () => {
  const { store, marks, audits } = createStore([payout()]);
  const { notifier, sent } = createNotifier();
  const { provider } = createProvider({ settlements: [] });
  const service = new PayoutSettlementService(store, provider, notifier, logger);

  const result = await service.reconcile(10);

  assert.equal(result.settled, 0);
  assert.equal(marks.length, 0);
  assert.equal(sent.length, 0);
  assert.equal(audits.length, 0);
});

test("an authoritative settlement marks the existing payout successful", async () => {
  const { store, marks, audits, adminNotifications } = createStore([payout()]);
  const { notifier, sent } = createNotifier();
  const { provider, calls } = createProvider({
    settlements: [settlement()],
    transactions: { "3090024": [settlementTransaction()] },
  });
  const service = new PayoutSettlementService(store, provider, notifier, logger);

  const result = await service.reconcile(10);

  // Reconciliation asks only for successful settlements of this merchant's
  // own subaccount, bounded by the payout's age.
  const listCall = calls.find(([name]) => name === "listSettlements");
  assert.ok(listCall);
  const query = listCall![1] as Record<string, unknown>;
  assert.equal(query.subaccountCode, "ACCT_test_1");
  assert.equal(query.status, "success");
  assert.equal(typeof query.from, "string");
  assert.equal(typeof query.to, "string");

  assert.equal(result.settled, 1);
  assert.equal(result.errors, 0);
  assert.equal(marks.length, 1);
  assert.equal(marks[0]!.settlementReference, "3090024");
  assert.equal(marks[0]!.paymentReference, "PAY-1");
  assert.equal(marks[0]!.settledAt, "2026-12-20T00:00:00.000Z");

  // Merchant notification only after the authoritative confirmation.
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.ownerId, OWNER);
  assert.equal(sent[0]!.title, "Payout Successful");
  assert.match(sent[0]!.body, /₦99\.00/);

  // Admin activity entry with the merchant and settlement details.
  assert.equal(audits.length, 1);
  assert.equal(audits[0]!.action, "payout.settlement.confirmed");
  assert.equal(audits[0]!.metadata.merchantName, "Test Merchant");
  assert.equal(audits[0]!.metadata.settlementReference, "3090024");
  assert.equal(audits[0]!.metadata.paymentReference, "PAY-1");
  assert.equal(audits[0]!.metadata.status, "paid");

  // A separate admin notification (the Activity entry is not a substitute).
  assert.equal(adminNotifications.length, 1);
  assert.equal(adminNotifications[0]!.metadata.merchantName, "Test Merchant");
  assert.equal(adminNotifications[0]!.metadata.amountMinor, 9_900);
  assert.equal(adminNotifications[0]!.metadata.currency, "NGN");
  assert.equal(adminNotifications[0]!.metadata.paymentReference, "PAY-1");
  assert.equal(adminNotifications[0]!.metadata.settlementReference, "3090024");
});

test("concurrent duplicate reconciliations notify once", async () => {
  const { store, adminNotifications } = createStore([payout()]);
  const { notifier, sent } = createNotifier();
  const { provider } = createProvider({
    settlements: [settlement()],
    transactions: { "3090024": [settlementTransaction()] },
  });
  const service = new PayoutSettlementService(store, provider, notifier, logger);

  await Promise.all([
    service.reconcileMerchant(OWNER),
    service.reconcileMerchant(OWNER),
  ]);

  assert.equal(sent.length, 1);
  assert.equal(adminNotifications.length, 1);
});

test("failed unconfirmed settlements never appear successful", async () => {
  const { store, marks } = createStore([payout()]);
  const { notifier } = createNotifier();
  const { provider } = createProvider({
    settlements: [settlement({ status: "failed" })],
    transactions: { "3090024": [settlementTransaction()] },
  });
  const service = new PayoutSettlementService(store, provider, notifier, logger);

  const result = await service.reconcile(10);

  assert.equal(result.settled, 0);
  assert.equal(marks.length, 0);
});

test("a settlement for another payment never updates this payout", async () => {
  const { store, marks } = createStore([payout()]);
  const { notifier } = createNotifier();
  const { provider } = createProvider({
    settlements: [settlement()],
    transactions: { "3090024": [settlementTransaction({ reference: "PAY-OTHER" })] },
  });
  const service = new PayoutSettlementService(store, provider, notifier, logger);

  await service.reconcile(10);
  assert.equal(marks.length, 0);
});

test("a settlement cannot update another merchant's payout", async () => {
  const { store, marks } = createStore([payout()]);
  const { notifier } = createNotifier();
  const { provider } = createProvider({
    settlements: [settlement()],
    transactions: { "3090024": [settlementTransaction()] },
  });
  const service = new PayoutSettlementService(store, provider, notifier, logger);

  await service.reconcileMerchant(OTHER_OWNER);
  assert.equal(marks.length, 0);
});

test("a currency mismatch leaves the payout pending", async () => {
  const { store, marks } = createStore([payout()]);
  const { notifier } = createNotifier();
  const { provider } = createProvider({
    settlements: [settlement()],
    transactions: {
      "3090024": [settlementTransaction({ currency: "USD" })],
    },
  });
  const service = new PayoutSettlementService(store, provider, notifier, logger);

  const result = await service.reconcile(10);

  assert.equal(result.settled, 0);
  assert.equal(result.skipped, 1);
  assert.equal(marks.length, 0);
});

test("provider errors keep the payout pending instead of inventing a status", async () => {
  const { store, marks } = createStore([payout()]);
  const { notifier } = createNotifier();
  const { provider } = createProvider({ fail: true });
  const service = new PayoutSettlementService(store, provider, notifier, logger);

  const result = await service.reconcile(10);

  assert.equal(result.settled, 0);
  assert.equal(result.errors, 1);
  assert.equal(marks.length, 0);
});

test("payout money formatting uses exact minor units", () => {
  assert.match(formatPayoutAmount(9_900, "NGN"), /₦99\.00/);
  assert.match(formatPayoutAmount(1_234_567, "NGN"), /₦12,345\.67/);
});
