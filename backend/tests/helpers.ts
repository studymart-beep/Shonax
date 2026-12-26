import pino from "pino";
import type {
  CheckoutSubmissionSnapshot,
  DataStore,
  FxQuoteRecord,
  PaymentLinkExportPayment,
  StoredExchangeRateSnapshot,
  StoredPayment,
  PaymentLink,
  RecoveryCodeRecord,
} from "../src/server/data/types.js";
import { createApp, type AppServices } from "../src/server/app.js";
import { loadConfig } from "../src/server/config.js";
import { ApiError } from "../src/server/errors.js";
import type { AuthService, VerifiedIdentity } from "../src/server/auth/auth-service.js";
import type { MfaFactorAdmin } from "../src/server/auth/mfa-service.js";
import { MfaService } from "../src/server/auth/mfa-service.js";
import type { EmailMessage, EmailProvider } from "../src/server/notifications/email-provider.js";
import { NotificationService } from "../src/server/notifications/notification-service.js";
import { CurrencyService } from "../src/server/payments/currency-service.js";
import type { FxRateProvider } from "../src/server/payments/currency-provider.js";
import { PaymentService } from "../src/server/payments/payment-service.js";
import type {
  PaymentProvider,
  VerifiedProviderPayment,
  VerifiedWebhookEvent,
} from "../src/server/payments/provider.js";
import type {
  MfaFactorSummary,
  NotificationCategory,
  NotificationDeliveryRecord,
  NotificationRecord,
} from "../src/contracts/index.js";

export type TestCalls = Record<string, unknown[][]>;

const DEFAULT_QUOTE_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const LINK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

export function createTestContext(options?: {
  providerConfigured?: boolean;
  providerName?: string;
  payoutSubaccountCode?: string | null;
  /** Per-owner settlement codes, to prove merchant isolation. */
  payoutSubaccountCodes?: Record<string, string | null>;
  /** A provider subaccount that already exists for the submitted bank details. */
  existingProviderSubaccount?: string | null;
  /** Number of initial subaccount creations that fail (retry safety). */
  subaccountCreationFailures?: number;
  /** Settlement banks returned by the fake provider bank list. */
  providerBanks?: Array<{ code: string; name: string }>;
  /** Payout records returned by the merchant and admin payout lists. */
  payouts?: import("../src/contracts/index.js").Payout[];
  /** Merchant payout totals; null simulates a missing aggregate migration. */
  payoutTotals?: import("../src/contracts/index.js").PayoutStatusTotal[] | null;
  /** Admin payout totals; null simulates a missing aggregate migration. */
  adminPayoutTotals?: import("../src/contracts/index.js").AdminPayoutStatusSummary[] | null;
  /** Owner ids returned by a merchant-name search. */
  profileSearchIds?: string[];
  /** Bank details keyed by owner id for admin payout rows. */
  payoutAccounts?: Record<
    string,
    { bankName: string; accountNumber: string; verifiedAccountName: string | null }
  >;
  /** Profile directory returned by profilesByIds. */
  profiles?: Record<
    string,
    { fullName: string; email: string; businessName: string | null }
  >;
  /** Workspace counts returned by the dashboard summary RPC. */
  dashboardCounts?: {
    paymentLinkCount: number;
    customerCount: number;
    transactionCount: number;
  };
  verifiedPayment?: VerifiedProviderPayment;
  webhookEvent?: VerifiedWebhookEvent;
  requireSignature?: string;
  link?: Partial<PaymentLink>;
  linkStats?: Partial<import("../../src/contracts/index.js").PaymentLinkStats>;
  fxNow?: number;
  env?: Record<string, string>;
  fxRates?: Record<string, number>;
  fxSourceTimestamp?: string;
  saveSnapshotFails?: boolean;
  emailConfigured?: boolean;
  emailFailures?: number;
  /** Number of initial verifyPayment calls that fail with a provider 502. */
  verifyPaymentFailures?: number;
  /** Status returned by the fake provider's refund-status lookup. */
  refundStatus?: string;
  /** Reference returned by the fake provider's refund-status lookup. */
  refundStatusReference?: string | null;
  /** Make the fake provider's refund-status lookup fail. */
  refundStatusFails?: boolean;
  /** Make fake audit writes fail (fail-closed verification). */
  auditFails?: boolean;
  /** Control the outcome of atomic duplicate-event claims. */
  claimProviderEventResult?: boolean;
  /** Stored status of the fixture payment. */
  paymentStatus?: string;
  /** Omit success/cancel URLs from test config (misconfiguration tests). */
  noSuccessUrl?: boolean;
  /** Make the fake private storage refuse removals. */
  storageRemoveFails?: boolean;
  /** Make the fake provider's settlement account update fail verification. */
  subaccountUpdateFails?: boolean;
  /** Make the fake store fail when saving payout account details. */
  payoutSaveFails?: boolean;
  /** Payment rows returned by the per-link report export. */
  exportPayments?: PaymentLinkExportPayment[];
  /** Payment rows returned by the merchant-wide transaction list/CSV. */
  merchantTransactions?: import("../src/contracts/index.js").Transaction[];
}) {
  const config = loadConfig({
    NODE_ENV: "test",
    CORS_ORIGINS: "http://localhost:3000,http://localhost:3001",
    LOG_LEVEL: "silent",
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
    PAYMENT_PROVIDER: "stripe",
    STRIPE_SECRET_KEY: "sk_test_example",
    STRIPE_WEBHOOK_SECRET: "whsec_example",
    ...(!options?.noSuccessUrl
      ? {
          STRIPE_SUCCESS_URL: "https://example.com/pay/success",
          STRIPE_CANCEL_URL: "https://example.com/pay/cancel",
        }
      : {}),
    PAYSTACK_ENABLED_CURRENCIES: "NGN,USD,GHS,ZAR,KES",
    PLATFORM_COMMISSION_RATE_BPS: "250",
    ...(options?.env ?? {}),
  });

  const logger = pino({ level: "silent" });
  const calls: TestCalls = {};

  const identities: Record<string, VerifiedIdentity> = {
    "customer-token": {
      id: "11111111-1111-1111-1111-111111111111",
      email: "customer@example.com",
      emailVerified: true,
      mfaRequired: false,
      aal: "aal1",
    },
    "other-customer-token": {
      id: "22222222-2222-2222-2222-222222222222",
      email: "other@example.com",
      emailVerified: true,
      mfaRequired: false,
      aal: "aal1",
    },
    "admin-token": {
      id: "33333333-3333-3333-3333-333333333333",
      email: "admin@example.com",
      emailVerified: true,
      mfaRequired: false,
      aal: "aal1",
    },
    "unverified-token": {
      id: "44444444-4444-4444-4444-444444444444",
      email: "unverified@example.com",
      emailVerified: false,
      mfaRequired: false,
      aal: "aal1",
    },
    "mfa-pending-token": {
      id: "11111111-1111-1111-1111-111111111111",
      email: "customer@example.com",
      emailVerified: true,
      mfaRequired: true,
      aal: "aal1",
    },
    "mfa-verified-token": {
      id: "11111111-1111-1111-1111-111111111111",
      email: "customer@example.com",
      emailVerified: true,
      mfaRequired: true,
      aal: "aal2",
    },
  };

  const auth: AuthService = {
    async verifyAccessToken(token) {
      return identities[token] ?? null;
    },
    async getRole(userId) {
      return userId === identities["admin-token"]!.id ? "admin" : "user";
    },
  };

  const payment: StoredPayment = {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    ownerId: identities["customer-token"]!.id,
    paymentLinkId: LINK_ID,
    customerId: null,
    reference: "shx_test_reference",
    provider: "stripe",
    providerPaymentId: "pi_test_123",
    providerStatus: "requires_payment_method",
    checkoutUrl: "https://checkout.example.com/session",
    amountMinor: 5000,
    currency: "USD",
    baseAmountMinor: 5000,
    baseCurrency: "USD",
    fxQuoteId: DEFAULT_QUOTE_ID,
    fxRate: 1,
    fxRateSource: "identity",
    fxRateAt: new Date().toISOString(),
    paymentMethod: null,
    status: (options?.paymentStatus ?? "pending") as StoredPayment["status"],
    netAmountMinor: null,
    providerChargedMinor: null,
    providerFeeMinor: null,
    commissionRateBps: null,
    customerName: "Guest Buyer",
    customerEmail: "buyer@example.com",
    customerPhone: null,
    description: "Test payment",
    idempotencyKey: "idem_test_123",
    verifiedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const now = options?.fxNow ?? Date.now();
  const nowIso = new Date(now).toISOString();

  const link: PaymentLink = {
    id: LINK_ID,
    code: "lnk_test",
    title: "Test link",
    description: null,
    amountMinor: 5000,
    currency: "NGN",
    status: "active",
    customFields: [],
    collectName: true,
    collectEmail: true,
    collectPhone: false,
    expiresAt: null,
    formVersion: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...options?.link,
  };

  const quotes = new Map<string, FxQuoteRecord>();
  quotes.set(DEFAULT_QUOTE_ID, {
    id: DEFAULT_QUOTE_ID,
    ownerId: identities["customer-token"]!.id,
    paymentLinkId: link.id,
    baseCurrency: link.currency,
    baseAmountMinor: link.amountMinor,
    currency: link.currency,
    rate: 1,
    markupBps: 0,
    convertedAmountMinor: link.amountMinor,
    source: "identity",
    sourceTimestamp: nowIso,
    createdAt: nowIso,
    expiresAt: new Date(now + 15 * 60_000).toISOString(),
    minimumMinor: 200,
    consumedPaymentId: null,
  });

  let latestSnapshot: StoredExchangeRateSnapshot | null = null;
  let accountSettings: import("../src/contracts/index.js").AccountSettings = {
    payoutCurrency: "NGN",
    timezone: "UTC",
    theme: "light",
    language: "en",
    country: "NG",
    dateFormat: "system",
    currencyDisplay: "symbol",
    notificationsEnabled: true,
    notificationPreferences: {
      successfulPayments: true,
      failedPayments: true,
      pendingPayments: true,
      paymentLinkActivity: true,
      accountUpdates: true,
      securityAlerts: true,
      payoutAccount: true,
      email: true,
      inApp: true,
    },
    updatedAt: null,
  };
  const events = new Set<string>();
  const processedEvents = new Set<string>();
  const eventErrors = new Map<string, string>();
  let lastRecordedEventId = "";
  const commissionedPaymentIds = new Set<string>();
  const settledPaymentIds = new Set<string>();
  const fakeRefunds: Array<{
    id: string;
    paymentId: string;
    ownerId: string;
    amountMinor: number;
    currency: string;
    status: string;
    reason: string | null;
    providerRefundId: string | null;
    createdAt: string;
  }> = [];
  let refundSequence = 0;
  let fakePayoutAccount: import("../src/contracts/index.js").PayoutAccount | null = null;
  let paymentSequence = 0;
  const uploads = new Map<string, import("../src/server/data/types.js").CheckoutUploadRecord>();
  const submissions: Array<Record<string, unknown>> = [];
  const createdPayments: Array<Record<string, unknown>> = [];
  let uploadSequence = 0;
  let submissionSequence = 0;

  let clock = now;
  let notificationSequence = 0;
  let deliverySequence = 0;
  let recoverySequence = 0;
  const notifications: Array<
    NotificationRecord & { ownerId: string; dedupeKey: string; inApp: boolean }
  > = [];
  const deliveries: NotificationDeliveryRecord[] = [];
  const adminNotifications: Array<
    import("../src/contracts/index.js").AdminNotification & { dedupeKey: string }
  > = [];
  let adminNotificationSequence = 0;
  const recoveryCodes: Array<
    RecoveryCodeRecord & { ownerId: string; usedAt: string | null }
  > = [];

  const storeMethods: Record<string, (...args: unknown[]) => Promise<unknown>> = {
    checkHealth: async () => true,
    getAccountSettings: async () => accountSettings,
    updateAccountSettings: async (_userId, patch) => {
      const update = patch as Partial<import("../src/contracts/index.js").AccountSettings> & {
        notificationPreferences?: Partial<
          import("../src/contracts/index.js").AccountSettings["notificationPreferences"]
        >;
      };
      accountSettings = {
        ...accountSettings,
        ...update,
        notificationPreferences: {
          ...accountSettings.notificationPreferences,
          ...(update.notificationPreferences ?? {}),
        },
        updatedAt: new Date().toISOString(),
      };
      calls.updateAccountSettings = [
        ...(calls.updateAccountSettings ?? []),
        [update],
      ];
      return accountSettings;
    },
    getPayoutAccount: async (userId?: string) => {
      calls.getPayoutAccount = [
        ...(calls.getPayoutAccount ?? []),
        [userId],
      ];
      if (options?.payoutSubaccountCodes) {
        const code = options.payoutSubaccountCodes[userId ?? ""];
        if (!code) return { hasAccount: false, payout: null };
        return {
          hasAccount: true,
          payout: {
            id: "payout-test-id",
            bankName: "Test Bank",
            accountNumber: "****0000",
            verifiedAccountName: "Test Merchant",
            subaccountCode: code,
            settlementReady: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        };
      }
      if (fakePayoutAccount) {
        return { hasAccount: true, payout: fakePayoutAccount };
      }
      return options?.payoutSubaccountCode
        ? {
            hasAccount: true,
            payout: {
              id: "payout-test-id",
              bankName: "Test Bank",
              accountNumber: "****0000",
              verifiedAccountName: "Test Merchant",
              subaccountCode: options.payoutSubaccountCode,
              settlementReady: true,
              createdAt: nowIso,
              updatedAt: nowIso,
            },
          }
        : { hasAccount: false, payout: null };
    },
    upsertPayoutAccount: async (
      _userId: string,
      patch: { bankName: string; accountNumber: string; verifiedAccountName: string; subaccountCode?: string | null },
    ) => {
      if (options?.payoutSaveFails) {
        calls.upsertPayoutAccount = [...(calls.upsertPayoutAccount ?? []), [patch]];
        throw new Error("database write failed");
      }
      calls.upsertPayoutAccount = [...(calls.upsertPayoutAccount ?? []), [patch]];
      fakePayoutAccount = {
        id: "payout-test-id",
        bankName: patch.bankName,
        accountNumber: patch.accountNumber,
        verifiedAccountName: patch.verifiedAccountName,
        subaccountCode: patch.subaccountCode ?? "",
        settlementReady: Boolean(patch.subaccountCode?.trim()),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return { hasAccount: true, payout: fakePayoutAccount };
    },
    confirmPayoutAccount: async () => {
      calls.confirmPayoutAccount = [...(calls.confirmPayoutAccount ?? []), []];
    },
    recordSettlementForPayment: async (input: { paymentId: string }) => {
      // Emulate the DB unique constraint on payout_items.payment_id:
      // repeat recordings for the same payment are ignored, so `calls`
      // reflects effective (non-duplicate) settlements.
      if (settledPaymentIds.has(input.paymentId)) return;
      settledPaymentIds.add(input.paymentId);
      calls.recordSettlementForPayment = [
        ...(calls.recordSettlementForPayment ?? []),
        [input],
      ];
    },
    listPendingPaymentsForReconciliation: async (input: {
      createdAfterIso: string;
      createdBeforeIso: string;
      limit: number;
    }) => {
      calls.listPendingPaymentsForReconciliation = [
        ...(calls.listPendingPaymentsForReconciliation ?? []),
        [input],
      ];
      return ["pending", "processing", "requires_action"].includes(
        payment.status,
      ) && payment.providerPaymentId
        ? [payment]
        : [];
    },
    getPaymentById: async (paymentId: string) =>
      paymentId === payment.id ? payment : null,
    getProfile: async (userId) => ({
      id: userId,
      fullName: "Test Customer",
      email: identities["customer-token"]!.email,
      phone: "+10000000000",
      accountType: "individual",
      businessName: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    }),
    createNotification: async (input) => {
      const record = input as {
        ownerId: string;
        category: NotificationCategory;
        title: string;
        body: string;
        metadata: Record<string, unknown>;
        dedupeKey: string;
        inApp: boolean;
      };
      const existing = notifications.find(
        (row) =>
          row.ownerId === record.ownerId && row.dedupeKey === record.dedupeKey,
      );
      if (existing) {
        return { id: existing.id, created: false };
      }

      notificationSequence += 1;
      const notification: NotificationRecord & {
        ownerId: string;
        dedupeKey: string;
        inApp: boolean;
      } = {
        id: `90000000-0000-4000-8000-${String(notificationSequence).padStart(12, "0")}`,
        ownerId: record.ownerId,
        dedupeKey: record.dedupeKey,
        inApp: record.inApp,
        category: record.category,
        title: record.title,
        body: record.body,
        metadata: record.metadata,
        readAt: null,
        createdAt: new Date(clock).toISOString(),
      };
      notifications.push(notification);
      calls.createNotification = [
        ...(calls.createNotification ?? []),
        [input],
      ];
      return { id: notification.id, created: true };
    },
    listNotifications: async (ownerId, options) => {
      const opts = options as { limit: number; offset: number };
      const scoped = notifications
        .filter((row) => row.ownerId === ownerId && row.inApp)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return {
        items: scoped
          .slice(opts.offset, opts.offset + opts.limit)
          .map(({ ownerId: _owner, dedupeKey: _key, inApp: _inApp, ...row }) => row),
        total: scoped.length,
        unreadCount: scoped.filter((row) => !row.readAt).length,
      };
    },
    markNotificationRead: async (ownerId, id) => {
      const row = notifications.find(
        (entry) => entry.ownerId === ownerId && entry.id === id,
      );
      if (!row) return false;
      if (!row.readAt) row.readAt = new Date(clock).toISOString();
      return true;
    },
    markAllNotificationsRead: async (ownerId) => {
      let updated = 0;
      for (const row of notifications) {
        if (row.ownerId !== ownerId || row.readAt) continue;
        row.readAt = new Date(clock).toISOString();
        updated += 1;
      }
      return updated;
    },
    createAdminNotification: async (input) => {
      const record = input as {
        category: string;
        title: string;
        body: string;
        metadata: Record<string, unknown>;
        dedupeKey: string;
      };
      const existing = adminNotifications.find(
        (row) => row.dedupeKey === record.dedupeKey,
      );
      if (existing) return { id: existing.id, created: false };

      adminNotificationSequence += 1;
      const notification = {
        id: `91000000-0000-4000-8000-${String(adminNotificationSequence).padStart(12, "0")}`,
        category: record.category,
        title: record.title,
        body: record.body,
        metadata: record.metadata,
        dedupeKey: record.dedupeKey,
        readAt: null,
        createdAt: new Date(clock).toISOString(),
      };
      adminNotifications.unshift(notification);
      calls.createAdminNotification = [
        ...(calls.createAdminNotification ?? []),
        [input],
      ];
      return { id: notification.id, created: true };
    },
    listAdminNotifications: async (options) => {
      const opts = options as {
        limit: number;
        offset: number;
        unreadOnly?: boolean;
      };
      const scoped = adminNotifications.filter(
        (row) => !opts.unreadOnly || !row.readAt,
      );
      return {
        items: scoped
          .slice(opts.offset, opts.offset + opts.limit)
          .map(({ dedupeKey: _key, ...row }) => row),
        total: scoped.length,
      };
    },
    adminNotificationUnreadCount: async () =>
      adminNotifications.filter((row) => !row.readAt).length,
    markAdminNotificationRead: async (id) => {
      const row = adminNotifications.find((entry) => entry.id === id);
      if (!row) return false;
      if (!row.readAt) row.readAt = new Date(clock).toISOString();
      return true;
    },
    markAllAdminNotificationsRead: async () => {
      let updated = 0;
      for (const row of adminNotifications) {
        if (row.readAt) continue;
        row.readAt = new Date(clock).toISOString();
        updated += 1;
      }
      return updated;
    },
    createNotificationDelivery: async (input) => {
      const record = input as {
        notificationId: string;
        ownerId: string;
        channel: "email";
        recipient: string;
        subject: string;
        body: string;
        status: NotificationDeliveryRecord["status"];
        lastError: string | null;
        nextAttemptAt: string;
      };
      const existing = deliveries.find(
        (row) =>
          row.notificationId === record.notificationId &&
          row.channel === record.channel,
      );
      if (existing) return existing.id;

      deliverySequence += 1;
      const delivery: NotificationDeliveryRecord = {
        id: `91000000-0000-4000-8000-${String(deliverySequence).padStart(12, "0")}`,
        notificationId: record.notificationId,
        ownerId: record.ownerId,
        channel: record.channel,
        recipient: record.recipient,
        subject: record.subject,
        body: record.body,
        status: record.status,
        attempts: 0,
        maxAttempts: 3,
        lastError: record.lastError,
        nextAttemptAt: record.nextAttemptAt,
        providerMessageId: null,
        actionUrl: (record as { actionUrl?: string | null }).actionUrl ?? null,
        actionLabel: (record as { actionLabel?: string | null }).actionLabel ?? null,
        createdAt: new Date(clock).toISOString(),
        updatedAt: new Date(clock).toISOString(),
      };
      deliveries.push(delivery);
      return delivery.id;
    },
    updateNotificationDelivery: async (input) => {
      const record = input as {
        id: string;
        status: NotificationDeliveryRecord["status"];
        attempts: number;
        lastError: string | null;
        nextAttemptAt: string;
        providerMessageId: string | null;
      };
      const delivery = deliveries.find((row) => row.id === record.id);
      if (!delivery) return;
      delivery.status = record.status;
      delivery.attempts = record.attempts;
      delivery.lastError = record.lastError;
      delivery.nextAttemptAt = record.nextAttemptAt;
      delivery.providerMessageId = record.providerMessageId;
      delivery.updatedAt = new Date(clock).toISOString();
    },
    listDueNotificationDeliveries: async (nowIso, limit) => {
      return deliveries
        .filter(
          (row) =>
            row.status === "queued" &&
            new Date(row.nextAttemptAt).getTime() <=
              new Date(nowIso as string).getTime(),
        )
        .sort((a, b) => a.nextAttemptAt.localeCompare(b.nextAttemptAt))
        .slice(0, limit as number);
    },
    replaceRecoveryCodes: async (ownerId, codeHashes) => {
      const kept = recoveryCodes.filter((row) => row.ownerId !== ownerId);
      recoveryCodes.length = 0;
      recoveryCodes.push(...kept);
      for (const hash of codeHashes as string[]) {
        recoverySequence += 1;
        recoveryCodes.push({
          id: `92000000-0000-4000-8000-${String(recoverySequence).padStart(12, "0")}`,
          ownerId,
          codeHash: hash,
          createdAt: new Date(clock).toISOString(),
          usedAt: null,
        });
      }
    },
    listUnusedRecoveryCodes: async (ownerId) =>
      recoveryCodes
        .filter((row) => row.ownerId === ownerId && !row.usedAt)
        .map((row) => ({
          id: row.id,
          codeHash: row.codeHash,
          createdAt: row.createdAt,
        })),
    consumeRecoveryCode: async (ownerId, id) => {
      const row = recoveryCodes.find(
        (entry) =>
          entry.ownerId === ownerId && entry.id === id && !entry.usedAt,
      );
      if (!row) return false;
      row.usedAt = new Date(clock).toISOString();
      return true;
    },
    countUnusedRecoveryCodes: async (ownerId) =>
      recoveryCodes.filter((row) => row.ownerId === ownerId && !row.usedAt)
        .length,
    deleteRecoveryCodes: async (ownerId) => {
      const kept = recoveryCodes.filter((row) => row.ownerId !== ownerId);
      recoveryCodes.length = 0;
      recoveryCodes.push(...kept);
    },
    listTransactions: async (ownerId) => {
      calls.listTransactions = [...(calls.listTransactions ?? []), [ownerId]];
      const items = options?.merchantTransactions ?? [];
      return { items, total: items.length };
    },
    getReportSummary: async () => ({
      currency: "USD",
      from: nowIso,
      to: nowIso,
      grossMinor: 5_000,
      commissionMinor: 50,
      netMinor: 4_950,
      successfulCount: 1,
      refundedMinor: 0,
    }),
    getDashboardSummary: async () => ({
      currency: "USD",
      revenueMinor: 0,
      successfulCount: 0,
      pendingCount: 0,
      failedCount: 0,
      activeLinkCount: 0,
      ...(options?.dashboardCounts ?? {}),
    }),
    getDashboardOverview: async (
      _ownerId: string,
      _currency: string,
      range: string,
    ) => {
      calls.getDashboardOverview = [
        ...(calls.getDashboardOverview ?? []),
        [range],
      ];
      return {
        summary: {
          currency: "USD",
          revenueMinor: 0,
          successfulCount: 0,
          pendingCount: 0,
          failedCount: 0,
          activeLinkCount: 0,
          ...(options?.dashboardCounts ?? {}),
        },
        series: {
          daily: [],
          weekly: [],
          monthly: [],
          [range]: [],
        },
        transactions: [],
      };
    },
    listPaymentLinks: async (ownerId: string, options: unknown) => {
      calls.listPaymentLinks = [
        ...(calls.listPaymentLinks ?? []),
        [ownerId, options],
      ];
      return { items: [], total: 0 };
    },
    listCustomers: async () => ({ items: [], total: 0 }),
    listPayouts: async (ownerId: string) => {
      calls.listPayouts = [...(calls.listPayouts ?? []), [ownerId]];
      const items = options?.payouts ?? [];
      return { items, total: items.length };
    },
    listPendingPayouts: async () => [],
    getPayoutByOwnerReference: async () => null,
    markPayoutSettled: async () => ({ outcome: "skipped", payout: null }),
    payoutTotalsByCurrency: async () =>
      options?.payoutTotals === undefined ? [] : options.payoutTotals,
    adminPayoutSummary: async () =>
      options?.adminPayoutTotals === undefined
        ? []
        : options.adminPayoutTotals,
    searchProfileIds: async (search: string) => {
      calls.searchProfileIds = [...(calls.searchProfileIds ?? []), [search]];
      return options?.profileSearchIds ?? [];
    },
    payoutAccountsByOwnerIds: async () => options?.payoutAccounts ?? {},
    adminListPayouts: async (adminOptions: { status?: string; ownerIds?: string[] }) => {
      calls.adminListPayouts = [
        ...(calls.adminListPayouts ?? []),
        [adminOptions],
      ];
      const items = (options?.payouts ?? []).map((payout) => ({
        ...payout,
        ownerId: identities["customer-token"]!.id,
      }));
      return { items, total: items.length };
    },
    adminOverview: async () => ({
      users: 1,
      activePaymentLinks: 0,
      successfulPayments: 0,
      grossVolumeMinor: 0,
      currency: "USD",
      pendingPayouts: 0,
      openDisputes: 0,
      databaseConnected: true,
      provider: { name: "none", configured: false },
    }),
    adminListUsers: async () => ({ items: [], total: 0 }),
    adminFinancialSummary: async (currency: string) => ({
      available: true,
      currency,
      merchantsTotal: 1,
      paymentLinksTotal: 1,
      merchantGrossMinor: 0,
      merchantRefundedMinor: 0,
      merchantNetMinor: 0,
      commissionAccruedMinor: 0,
      commissionSettledMinor: 0,
      commissionWaivedMinor: 0,
      settlementsPendingMinor: 0,
      settlementsPendingCount: 0,
      settlementsPaidMinor: 0,
      settlementsPaidCount: 0,
      refundsSucceededMinor: 0,
      disputesOpenMinor: 0,
      disputesOpenCount: 0,
    }),
    adminGetUser: async () => null,
    adminListTransactions: async () => ({ items: [], total: 0 }),
    adminListPaymentLinks: async () => ({ items: [], total: 0 }),
    adminPaymentLinkStats: async () => ({}),
    adminMerchantTotals: async () => ({}),
    profilesByIds: async () => options?.profiles ?? {},
    adminListAuditLogs: async () => ({ items: [], total: 0 }),
    adminGetPlatformSettings: async () => ({
      commissionRateBps: 250,
      defaultCurrency: "NGN",
      payoutsEnabled: false,
      updatedAt: null,
    }),
    getPaymentLink: async (ownerId, id) =>
      ownerId === identities["customer-token"]!.id && id === link.id ? link : null,
    // Mirrors SupabaseDataStore: expiry is derived from the timestamp.
    getPublicPaymentLink: async (code) => {
      if (code !== link.code) return null;
      const status =
        link.status === "disabled"
          ? "disabled"
          : link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()
            ? "expired"
            : "active";
      return {
        link: { ...link, status },
        businessName: "Test Business",
        ownerId: identities["customer-token"]!.id,
      };
    },
    getPublicPaymentLinkBySlug: async (slug) => {
      if (!link.slug || slug.toLowerCase() !== link.slug.toLowerCase()) return null;
      const status =
        link.status === "disabled"
          ? "disabled"
          : link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()
            ? "expired"
            : "active";
      return {
        link: { ...link, status },
        businessName: "Test Business",
        ownerId: identities["customer-token"]!.id,
      };
    },
    createPaymentLink: async (ownerId, input) => {
      const created = { ...link, ...(input as Record<string, unknown>) } as PaymentLink;
      return created;
    },
    updatePaymentLink: async (ownerId, id, patch) => {
      if (ownerId !== identities["customer-token"]!.id || id !== link.id) return null;
      return { ...link, ...(patch as Record<string, unknown>) } as PaymentLink;
    },
    removePaymentLink: async (ownerId, id) =>
      ownerId === identities["customer-token"]!.id && id === link.id,
    getPaymentLinksSummary: async () => ({
      totalLinks: 1,
      successfulPayments: 0,
      partiallyRefundedPayments: 0,
      refundedPayments: 0,
      pendingPayments: 0,
      failedPayments: 0,
      disputedPayments: 0,
      collected: [],
    }),
    getPaymentLinkStats: async () => ({
      paymentLinkId: link.id,
      successfulPayments: 0,
      pendingPayments: 0,
      failedPayments: 0,
      collected: [],
      lastPaymentAt: null,
      ...options?.linkStats,
    }),
    listPaymentLinkStats: async () => ({}),
    listPaymentLinkPayments: async () => ({
      items: [],
      total: options?.linkStats?.successfulPayments ?? 0,
    }),
    listPaymentLinkAudit: async () => [],
    listPaymentLinkExportPayments: async (ownerId, linkId, opts) => {
      if (ownerId !== identities["customer-token"]!.id || linkId !== link.id) {
        return { items: [], total: 0 };
      }
      const matching = (options?.exportPayments ?? []).filter((payment) =>
        opts.statuses.includes(payment.status),
      );
      return {
        items: matching.slice(opts.offset, opts.offset + opts.limit),
        total: matching.length,
      };
    },
    listCheckoutSubmissionSnapshots: async (ownerId, linkId, paymentIds) => {
      if (ownerId !== identities["customer-token"]!.id || linkId !== link.id) {
        return [];
      }
      return submissions
        .filter(
          (row) =>
            typeof row.paymentId === "string" &&
            paymentIds.includes(row.paymentId),
        )
        .map((row) => ({
          id: row.id as string,
          paymentId: row.paymentId as string,
          fieldSnapshot: (row.fieldSnapshot ?? []) as CheckoutSubmissionSnapshot["fieldSnapshot"],
          answers: (row.answers ?? {}) as CheckoutSubmissionSnapshot["answers"],
          customerName: (row.customerName ?? null) as string | null,
          customerEmail: (row.customerEmail ?? null) as string | null,
          customerPhone: (row.customerPhone ?? null) as string | null,
          createdAt: nowIso,
        }));
    },
    listPaymentLinkSubmissions: async (ownerId, linkId) => {
      if (ownerId !== identities["customer-token"]!.id || linkId !== link.id) return [];
      return submissions.map((row) => {
        const payment = createdPayments.find((entry) => entry.id === row.paymentId);
        return {
          id: row.id,
          paymentLinkId: link.id,
          paymentId: row.paymentId ?? null,
          paymentReference: (payment?.reference as string) ?? null,
          paymentStatus: (payment?.status as string) ?? null,
          customerName: row.customerName ?? null,
          customerEmail: row.customerEmail ?? null,
          customerPhone: row.customerPhone ?? null,
          amountMinor: row.amountMinor ?? null,
          currency: row.currency ?? null,
          formVersion: row.formVersion ?? 1,
          answers: (() => {
            const snapshot = (row.fieldSnapshot as Array<Record<string, unknown>>) ?? [];
            const rawAnswers = (row.answers as Record<string, unknown>) ?? {};
            return snapshot.map((field) => ({
              fieldId: field.id as string,
              label: field.label as string,
              type: field.type as string,
              value: rawAnswers[field.id as string] ?? null,
            }));
          })(),
          files: [...uploads.values()]
            .filter((upload) => upload.submissionId === row.id && upload.status === "verified")
            .map((upload) => ({
              id: upload.id,
              fieldId: upload.fieldId,
              originalName: upload.originalName,
              contentType: upload.contentType,
              sizeBytes: upload.sizeBytes,
              createdAt: upload.createdAt,
            })),
          createdAt: nowIso,
        };
      });
    },
    createCheckoutSubmission: async (input) => {
      const record = input as Record<string, unknown>;
      submissionSequence += 1;
      const id = `20000000-0000-4000-8000-${String(submissionSequence).padStart(12, "0")}`;
      submissions.push({
        id,
        paymentId: record.paymentId ?? null,
        customerName: record.customerName,
        customerEmail: record.customerEmail,
        customerPhone: record.customerPhone,
        amountMinor: record.amountMinor,
        currency: record.currency,
        formVersion: record.formVersion,
        answers: record.answers,
        fieldSnapshot: record.fieldSnapshot,
      });
      calls.createCheckoutSubmission = [...(calls.createCheckoutSubmission ?? []), [input]];
      return { id, created: true };
    },
    attachCheckoutSubmissionPayment: async (input) => {
      calls.attachCheckoutSubmissionPayment = [...(calls.attachCheckoutSubmissionPayment ?? []), [input]];
      const row = submissions.find((entry) => entry.id === (input as { submissionId: string }).submissionId);
      if (row) row.paymentId = (input as { paymentId: string }).paymentId;
    },
    createCheckoutUpload: async (input) => {
      const record = input as Record<string, unknown>;
      uploadSequence += 1;
      const upload = {
        id: `10000000-0000-4000-8000-${String(uploadSequence).padStart(12, "0")}`,
        ownerId: record.ownerId as string,
        paymentLinkId: record.paymentLinkId as string,
        submissionId: null,
        paymentId: null,
        fieldId: record.fieldId as string,
        storagePath: record.storagePath as string,
        originalName: record.originalName as string,
        contentType: record.contentType as string,
        sizeBytes: record.sizeBytes as number,
        status: "pending" as const,
        checksumSha256: null,
        createdAt: nowIso,
        verifiedAt: null,
        expiresAt: record.expiresAt as string,
      };
      uploads.set(upload.id, upload);
      calls.createCheckoutUpload = [...(calls.createCheckoutUpload ?? []), [input]];
      return upload;
    },
    getCheckoutUpload: async (id) => uploads.get(id as string) ?? null,
    getOwnedCheckoutUpload: async (ownerId, linkId, uploadId) => {
      const upload = uploads.get(uploadId as string);
      if (!upload || upload.ownerId !== ownerId || upload.paymentLinkId !== linkId || upload.status !== "verified") return null;
      return upload;
    },
    markCheckoutUploadVerified: async (input) => {
      const record = input as { id: string; contentType: string; sizeBytes: number; checksumSha256: string };
      const upload = uploads.get(record.id);
      if (upload) {
        upload.status = "verified";
        upload.contentType = record.contentType;
        upload.sizeBytes = record.sizeBytes;
        upload.checksumSha256 = record.checksumSha256;
      }
      calls.markCheckoutUploadVerified = [...(calls.markCheckoutUploadVerified ?? []), [input]];
    },
    markCheckoutUploadRejected: async (id) => {
      const upload = uploads.get(id as string);
      if (upload) upload.status = "rejected";
    },
    claimCheckoutUploads: async (input) => {
      const record = input as { uploadIds: string[]; submissionId: string; ownerId: string; linkId: string };
      const claimed: string[] = [];
      for (const id of record.uploadIds) {
        const upload = uploads.get(id);
        if (upload && upload.ownerId === record.ownerId && upload.paymentLinkId === record.linkId && upload.status === "verified" && (!upload.submissionId || upload.submissionId === record.submissionId)) {
          upload.submissionId = record.submissionId;
          claimed.push(id);
        }
      }
      calls.claimCheckoutUploads = [...(calls.claimCheckoutUploads ?? []), [input]];
      return claimed;
    },
    attachCheckoutUploadsToPayment: async (input) => {
      calls.attachCheckoutUploadsToPayment = [...(calls.attachCheckoutUploadsToPayment ?? []), [input]];
    },
    listExpiredPendingUploads: async () => [],
    listCheckoutUploadsForLink: async (ownerId, linkId) =>
      [...uploads.values()]
        .filter((upload) => upload.ownerId === ownerId && upload.paymentLinkId === linkId)
        .map((upload) => ({ id: upload.id, storagePath: upload.storagePath })),
    deleteCheckoutUpload: async (id) => { uploads.delete(id as string); },
    findOrCreateCustomer: async () => "dddddddd-dddd-dddd-dddd-dddddddddddd",
    createPayment: async (input) => {
      paymentSequence += 1;
      const created: StoredPayment = {
        ...payment,
        id: `e0000000-0000-4000-8000-${String(paymentSequence).padStart(12, "0")}`,
        paymentLinkId: (input as { paymentLinkId: string | null }).paymentLinkId,
        reference: (input as { reference: string }).reference,
        amountMinor: (input as { amountMinor: number }).amountMinor,
        netAmountMinor:
          (input as { netAmountMinor?: number }).netAmountMinor ?? null,
        commissionRateBps:
          (input as { commissionRateBps?: number }).commissionRateBps ?? null,
        currency: (input as { currency: string }).currency,
        baseAmountMinor: (input as { baseAmountMinor: number | null }).baseAmountMinor,
        baseCurrency: (input as { baseCurrency: string | null }).baseCurrency,
        fxQuoteId: (input as { fxQuoteId: string | null }).fxQuoteId,
        fxRate: (input as { fxRate: number | null }).fxRate,
        fxRateSource: (input as { fxRateSource: string | null }).fxRateSource,
        fxRateAt: (input as { fxRateAt: string | null }).fxRateAt,
        customerName: (input as { customerName: string | null }).customerName,
        customerEmail: (input as { customerEmail: string | null }).customerEmail,
        customerPhone: (input as { customerPhone: string | null }).customerPhone,
        description: (input as { description: string }).description,
        idempotencyKey: (input as { idempotencyKey: string | null }).idempotencyKey,
        status: "pending",
        providerPaymentId: null,
        providerStatus: null,
        checkoutUrl: null,
        verifiedAt: null,
      };
      calls.createPayment = [...(calls.createPayment ?? []), [input]];
      createdPayments.push(created as unknown as Record<string, unknown>);
      return created;
    },
    createFxQuote: async (input) => {
      const record: FxQuoteRecord = {
        id: "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1",
        ownerId: (input as { ownerId: string }).ownerId,
        paymentLinkId: (input as { paymentLinkId: string }).paymentLinkId,
        baseCurrency: (input as { baseCurrency: string }).baseCurrency,
        baseAmountMinor: (input as { baseAmountMinor: number }).baseAmountMinor,
        currency: (input as { quoteCurrency: string }).quoteCurrency,
        rate: (input as { rate: number }).rate,
        markupBps: (input as { markupBps: number }).markupBps,
        convertedAmountMinor: (input as { convertedAmountMinor: number }).convertedAmountMinor,
        source: (input as { source: string }).source,
        sourceTimestamp: (input as { sourceTimestamp: string }).sourceTimestamp,
        createdAt: nowIso,
        expiresAt: (input as { expiresAt: string }).expiresAt,
        minimumMinor: 200,
        consumedPaymentId: null,
      };
      quotes.set(record.id, record);
      calls.createFxQuote = [...(calls.createFxQuote ?? []), [input]];
      return record;
    },
    getFxQuote: async (id) => quotes.get(id as string) ?? null,
    consumeFxQuote: async (id, paymentId) => {
      const quote = quotes.get(id as string);
      if (!quote || quote.consumedPaymentId) return false;
      quote.consumedPaymentId = paymentId as string;
      calls.consumeFxQuote = [...(calls.consumeFxQuote ?? []), [id, paymentId]];
      return true;
    },
    saveExchangeRateSnapshot: async (input) => {
      if (options?.saveSnapshotFails) throw new Error("snapshot write failed");
      latestSnapshot = {
        ...(input as Omit<StoredExchangeRateSnapshot, "id">),
        id: "ffffffff-ffff-ffff-ffff-ffffffffffff",
      };
      return latestSnapshot;
    },
    getLatestExchangeRateSnapshot: async () => latestSnapshot,
    recordProviderEvent: async (input) => {
      const event = input as { providerEventId: string };
      if (events.has(event.providerEventId)) {
        const processed = processedEvents.has(event.providerEventId);
        return {
          id: "event-existing",
          duplicate: true,
          processedAt: processed ? nowIso : null,
          processingError: processed
            ? null
            : (eventErrors.get(event.providerEventId) ?? "previous attempt failed"),
        };
      }
      events.add(event.providerEventId);
      lastRecordedEventId = event.providerEventId;
      return { id: "event-new", duplicate: false };
    },
    claimProviderEvent: async (id: string, previousError: string | null) => {
      calls.claimProviderEvent = [...(calls.claimProviderEvent ?? []), [id, previousError]];
      return options?.claimProviderEventResult ?? true;
    },
    adminCreateRefund: async (input: {
      paymentId: string;
      ownerId: string;
      amountMinor: number;
      currency: string;
      reason: string | null;
      providerRefundId?: string | null;
      providerRefundReference?: string | null;
      status?: string;
    }) => {
      refundSequence += 1;
      const refund = {
        id: `refund-test-${refundSequence}`,
        paymentId: input.paymentId,
        ownerId: input.ownerId,
        amountMinor: input.amountMinor,
        currency: input.currency,
        status: input.status ?? "pending",
        reason: input.reason,
        providerRefundId: input.providerRefundId ?? null,
        providerRefundReference: input.providerRefundReference ?? null,
        createdAt: nowIso,
      };
      fakeRefunds.push(refund);
      calls.adminCreateRefund = [...(calls.adminCreateRefund ?? []), [input]];
      return refund.id;
    },
    adminListRefunds: async (options: { limit: number; offset: number }) => ({
      items: [...fakeRefunds]
        .reverse()
        .slice(options.offset, options.offset + options.limit),
      total: fakeRefunds.length,
    }),
    adminUpdateRefund: async (
      id: string,
      patch: {
        providerRefundId?: string | null;
        providerRefundReference?: string | null;
        status?: string;
      },
    ) => {
      calls.adminUpdateRefund = [...(calls.adminUpdateRefund ?? []), [id, patch]];
      const refund = fakeRefunds.find((entry) => entry.id === id);
      if (refund) {
        if (patch.status !== undefined) refund.status = patch.status;
        if (patch.providerRefundId !== undefined) {
          refund.providerRefundId = patch.providerRefundId;
        }
        if (patch.providerRefundReference !== undefined) {
          (refund as { providerRefundReference?: string | null }).providerRefundReference =
            patch.providerRefundReference;
        }
      }
    },
    sumRefundsForPayment: async (
      paymentId: string,
      statuses: string[] = ["pending", "succeeded"],
    ) =>
      fakeRefunds
        .filter(
          (entry) =>
            entry.paymentId === paymentId && statuses.includes(entry.status),
        )
        .reduce((sum, entry) => sum + entry.amountMinor, 0),
    listRefundsForPayment: async (
      paymentId: string,
      statuses: string[] = ["pending", "succeeded"],
    ) =>
      fakeRefunds
        .filter(
          (entry) =>
            entry.paymentId === paymentId && statuses.includes(entry.status),
        )
        .map((entry) => ({
          ...entry,
          providerRefundReference: null,
        })),
    findRefundByProviderReference: async (
      providerReference: string,
      paymentId?: string,
    ) =>
      fakeRefunds
        .map((entry) => ({ ...entry, providerRefundReference: (entry as { providerRefundReference?: string | null }).providerRefundReference ?? null }))
        .find(
          (entry) =>
            ((entry as { providerRefundReference?: string | null }).providerRefundReference ===
              providerReference ||
              entry.providerRefundId === providerReference ||
              entry.id === providerReference) &&
            (!paymentId || entry.paymentId === paymentId),
        ) ?? null,
    findPendingRefundForPayment: async (
      paymentId: string,
      amountMinor: number,
    ) =>
      fakeRefunds
        .map((entry) => ({ ...entry, providerRefundReference: (entry as { providerRefundReference?: string | null }).providerRefundReference ?? null }))
        .find(
          (entry) =>
            entry.paymentId === paymentId &&
            entry.amountMinor === amountMinor &&
            entry.status === "pending",
        ) ?? null,
    getCommissionForPayment: async () => null,
    recordProviderFee: async (input: unknown) => {
      calls.recordProviderFee = [...(calls.recordProviderFee ?? []), [input]];
    },
    insertFinancialAdjustments: async (entries: Array<{ adjustmentKey: string }>) => {
      const applied = (calls.insertFinancialAdjustments ?? []) as unknown[][];
      const seen = new Set(
        applied.flat().map((entry) => (entry as { adjustmentKey: string }).adjustmentKey),
      );
      const fresh = entries.filter((entry) => !seen.has(entry.adjustmentKey));
      if (fresh.length > 0) {
        calls.insertFinancialAdjustments = [...applied, [fresh]];
      }
    },
    setFinancialAdjustmentStatus: async (keys: string[], status: string) => {
      calls.setFinancialAdjustmentStatus = [
        ...(calls.setFinancialAdjustmentStatus ?? []),
        [keys, status],
      ];
    },
    listFinancialAdjustmentsForPayment: async () => [],
    upsertDispute: async (input: {
      paymentId: string;
      ownerId: string;
      providerDisputeId: string | null;
      amountMinor: number;
      currency: string;
      status: string;
      reason: string | null;
      resolution?: string | null;
    }) => {
      calls.upsertDispute = [...(calls.upsertDispute ?? []), [input]];
      return {
        id: "dispute-test-id",
        paymentId: input.paymentId,
        ownerId: input.ownerId,
        providerDisputeId: input.providerDisputeId,
        status: input.status,
        resolution: input.resolution ?? null,
        amountMinor: input.amountMinor,
        currency: input.currency,
        reason: input.reason,
      };
    },
    updateDispute: async (id: string, patch: unknown) => {
      calls.updateDispute = [...(calls.updateDispute ?? []), [id, patch]];
    },
    getPaymentByReference: async (reference) =>
      reference === payment.reference ? payment : null,
    getPaymentByProviderReference: async (provider, providerPaymentId) =>
      provider === payment.provider && providerPaymentId === payment.providerPaymentId
        ? payment
        : null,
    markPaymentVerified: async (input) => {
      calls.markPaymentVerified = [
        ...(calls.markPaymentVerified ?? []),
        [input],
      ];
      // Compare-and-set guard, matching SupabaseDataStore semantics: a
      // stale writer must not overwrite a status someone else verified.
      if (input.expectedStatus && payment.status !== input.expectedStatus) {
        return false;
      }
      // Emulate the DB update so subsequent reads see the new status,
      // matching SupabaseDataStore.markPaymentVerified semantics.
      payment.status = input.status;
      payment.providerStatus = input.providerStatus ?? payment.providerStatus;
      if (input.providerPaymentId) {
        payment.providerPaymentId = input.providerPaymentId;
      }
      if (input.status === "successful") {
        payment.verifiedAt = nowIso;
      }
      return true;
    },
    setPaymentCheckout: async (input) => {
      calls.setPaymentCheckout = [...(calls.setPaymentCheckout ?? []), [input]];
    },
    createCommission: async (input: { paymentId: string }) => {
      // Emulate ON CONFLICT (payment_id) DO NOTHING: duplicates ignored.
      if (commissionedPaymentIds.has(input.paymentId)) return;
      commissionedPaymentIds.add(input.paymentId);
      calls.createCommission = [...(calls.createCommission ?? []), [input]];
    },
    finishProviderEvent: async (id: string, status?: string, error?: string) => {
      calls.finishProviderEvent = [
        ...(calls.finishProviderEvent ?? []),
        [id, status, error],
      ];
      // Mirror the real store: only a "processed" finish counts as done;
      // a "failed" finish leaves the event retryable and records the error.
      if (status === "processed") {
        // Fake event ids are synthetic ("event-new"/"event-existing");
        // mark every recorded event processed for simplicity.
        for (const eventId of events) processedEvents.add(eventId);
      } else if (status === "failed" && error) {
        eventErrors.set(lastRecordedEventId, error);
      }
    },
    audit: async (input) => {
      calls.audit = [...(calls.audit ?? []), [input]];
      if (options?.auditFails) {
        throw new Error("Simulated audit log write failure");
      }
    },
  };

  const store = new Proxy(storeMethods, {
    get(target, property) {
      if (property in target) return target[property as string];
      return async (...args: unknown[]) => {
        const key = String(property);
        calls[key] = [...(calls[key] ?? []), args];
        return null;
      };
    },
  }) as unknown as DataStore;

  const verifiedPayment = options?.verifiedPayment ?? {
    providerPaymentId: "pi_test_123",
    status: "successful" as const,
    providerStatus: "succeeded",
    amountMinor: payment.amountMinor,
    currency: payment.currency,
  };

  const webhookEvent = options?.webhookEvent ?? {
    providerEventId: "evt_test_1",
    eventType: "payment_intent.succeeded",
    paymentReference: payment.reference,
    providerPaymentId: "pi_test_123",
    payload: { id: "evt_test_1", type: "payment_intent.succeeded" },
  };

  const provider: PaymentProvider = {
    name: options?.providerName ?? "stripe",
    configured: options?.providerConfigured ?? true,
    async initializePayment(input) {
      calls.initializePayment = [...(calls.initializePayment ?? []), [input]];
      return {
        providerPaymentId: "cs_test_session",
        checkoutUrl: "https://checkout.example.com/cs_test_session",
      };
    },
    async verifyPayment() {
      if (verifyPaymentFailuresRemaining > 0) {
        verifyPaymentFailuresRemaining -= 1;
        throw new ApiError(
          502,
          "payment_provider_error",
          "The payment provider could not be reached. No payment was confirmed.",
        );
      }
      return verifiedPayment;
    },
    async verifyWebhook(_rawBody, headers) {
      const signature = headers["x-test-signature"];
      if (options?.requireSignature && signature !== options.requireSignature) {
        throw new ApiError(
          401,
          "invalid_webhook_signature",
          "The webhook signature is invalid.",
        );
      }
      return webhookEvent;
    },
    async refund(request: { amountMinor: number }) {
      calls.refund = [...(calls.refund ?? []), [request]];
      return { providerRefundId: "re_test_123", status: "succeeded" };
    },
    async getRefundStatus(providerRefundId: string) {
      calls.getRefundStatus = [...(calls.getRefundStatus ?? []), [providerRefundId]];
      if (options?.refundStatusFails) {
        throw new Error("Simulated provider refund status lookup failure");
      }
      return {
        providerRefundId,
        status: options?.refundStatus ?? "succeeded",
        reference: options?.refundStatusReference ?? null,
      };
    },
    async resolveBankAccount(
      _ownerId: string,
      bankName: string,
      accountNumber: string,
    ) {
      calls.resolveBankAccount = [
        ...(calls.resolveBankAccount ?? []),
        [_ownerId, bankName, accountNumber],
      ];
      return { success: true, verifiedAccountName: "Test Merchant" };
    },
    async listBanks() {
      return {
        success: true,
        banks: options?.providerBanks ?? [{ code: "058", name: "Test Bank" }],
      };
    },
    async findPaystackSubaccount(input: {
      bankName: string;
      accountNumber: string;
    }) {
      calls.findPaystackSubaccount = [
        ...(calls.findPaystackSubaccount ?? []),
        [input],
      ];
      return options?.existingProviderSubaccount
        ? { success: true, subaccountCode: options.existingProviderSubaccount }
        : { success: true };
    },
    async createPaystackSubaccount(
      ownerId: string,
      bankName: string,
      accountName: string,
      accountNumber: string,
      percentageCharge?: number,
    ) {
      calls.createPaystackSubaccount = [
        ...(calls.createPaystackSubaccount ?? []),
        [ownerId, bankName, accountName, accountNumber, percentageCharge],
      ];
      const failures = subaccountCreationFailuresRemaining;
      if (failures > 0) {
        subaccountCreationFailuresRemaining -= 1;
        return {
          success: false,
          error: "The settlement provider is temporarily unavailable.",
        };
      }
      return { success: true, subaccountCode: "ACCT_test_1" };
    },
    async updatePaystackSubaccount(input: {
      subaccountCode: string;
      bankName: string;
      accountName: string;
      accountNumber: string;
      percentageCharge?: number;
    }) {
      calls.updatePaystackSubaccount = [
        ...(calls.updatePaystackSubaccount ?? []),
        [input],
      ];
      if (options?.subaccountUpdateFails) {
        return {
          success: false,
          error:
            "The provider did not confirm the new account number. The previous settlement details are unchanged.",
        };
      }
      return {
        success: true,
        subaccountCode: input.subaccountCode,
        verifiedAccountNumber: input.accountNumber,
        verifiedBankName: input.bankName,
      };
    },
  };

  let verifyPaymentFailuresRemaining = options?.verifyPaymentFailures ?? 0;
  let subaccountCreationFailuresRemaining =
    options?.subaccountCreationFailures ?? 0;

  class TestEmailProvider implements EmailProvider {
    readonly name: "none" | "resend";
    sent: EmailMessage[] = [];
    failuresRemaining: number;

    constructor(
      public configured: boolean,
      failures = 0,
    ) {
      this.name = configured ? "resend" : "none";
      this.failuresRemaining = failures;
    }

    async send(message: EmailMessage): Promise<{ providerMessageId: string }> {
      if (!this.configured) {
        throw new Error("email_provider_not_configured");
      }
      if (this.failuresRemaining > 0) {
        this.failuresRemaining -= 1;
        throw new Error("provider_temporarily_unavailable");
      }
      this.sent.push(message);
      return { providerMessageId: `re_test_${this.sent.length}` };
    }
  }

  const mfaFactors = new Map<string, MfaFactorSummary[]>();
  const mfaAdmin: MfaFactorAdmin = {
    async listMfaFactors(userId) {
      calls.listMfaFactors = [...(calls.listMfaFactors ?? []), [userId]];
      return [...(mfaFactors.get(userId) ?? [])];
    },
    async deleteMfaFactor(userId, factorId) {
      calls.deleteMfaFactor = [
        ...(calls.deleteMfaFactor ?? []),
        [userId, factorId],
      ];
      const remaining = (mfaFactors.get(userId) ?? []).filter(
        (factor) => factor.id !== factorId,
      );
      mfaFactors.set(userId, remaining);
    },
  };

  const emailProvider = new TestEmailProvider(
    options?.emailConfigured ?? false,
    options?.emailFailures ?? 0,
  );
  const notificationService = new NotificationService(
    store,
    emailProvider,
    logger,
    {
      siteUrl: "http://localhost:3000",
      retryMaxAttempts: 3,
      retryBaseDelayMs: 1_000,
      now: () => clock,
    },
  );
  const mfaService = new MfaService(
    store,
    mfaAdmin,
    notificationService,
    logger,
    { recoveryCodeCount: 5, now: () => clock },
  );

  const paymentService = new PaymentService(
    config,
    store,
    provider,
    logger,
    notificationService,
  );

  const fxProvider: FxRateProvider = {
    name: "open-er-api",
    async fetchRates(baseCurrency) {
      return {
        baseCurrency,
        rates: options?.fxRates ?? {
          USD: 1,
          NGN: 1_600,
          GBP: 0.78,
          EUR: 0.92,
          GHS: 15,
          KES: 130,
          ZAR: 18,
          CAD: 1.36,
          AUD: 1.5,
        },
        source: "open-er-api",
        sourceTimestamp: options?.fxSourceTimestamp ?? nowIso,
        fetchedAt: nowIso,
        nextUpdateAt: null,
      };
    },
  };
  const currencyService = new CurrencyService(
    config,
    fxProvider,
    store,
    logger,
    () => now,
  );

  const storageBuffers = new Map<string, Buffer>();
  const storage: import("../src/server/storage/checkout-storage.js").CheckoutStorage = {
    configured: true,
    bucket: "checkout-uploads",
    async createSignedUpload(path) {
      return { bucket: "checkout-uploads", path, token: "test-token", uploadUrl: `https://storage.example.com/${path}?token=test-token` };
    },
    async download(path) {
      const buffer = storageBuffers.get(path);
      if (!buffer) throw new Error("not found");
      return buffer;
    },
    async remove(paths) {
      if (options?.storageRemoveFails) {
        throw new Error("The uploaded files could not be removed.");
      }
      for (const path of paths) storageBuffers.delete(path);
    },
    async createSignedDownloadUrl(path, opts) {
      return `https://storage.example.com/${path}?download=${encodeURIComponent(opts?.downloadName ?? "file")}&sig=test`;
    },
  };

  const services: AppServices = {
    config,
    logger,
    auth,
    store,
    provider,
    paymentService,
    currencyService,
    settlementService: null,
    storage,
    emailProvider,
    notificationService,
    mfaService,
  };

  return {
    app: createApp(services),
    services,
    calls,
    payment,
    link,
    quotes,
    store,
    provider,
    currencyService,
    config,
    identities,
    uploads,
    submissions,
    storageBuffers,
    storage,
    emailProvider,
    notificationService,
    mfaService,
    mfaFactors,
    notifications,
    deliveries,
    recoveryCodes,
    advanceTime: (ms: number) => {
      clock += ms;
    },
  };
}
