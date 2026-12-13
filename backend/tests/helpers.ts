import pino from "pino";
import type {
  DataStore,
  FxQuoteRecord,
  StoredExchangeRateSnapshot,
  StoredPayment,
  PaymentLink,
} from "../src/server/data/types.js";
import { createApp, type AppServices } from "../src/server/app.js";
import { loadConfig } from "../src/server/config.js";
import { ApiError } from "../src/server/errors.js";
import type { AuthService } from "../src/server/auth/auth-service.js";
import { CurrencyService } from "../src/server/payments/currency-service.js";
import type { FxRateProvider } from "../src/server/payments/currency-provider.js";
import { PaymentService } from "../src/server/payments/payment-service.js";
import type {
  PaymentProvider,
  VerifiedProviderPayment,
  VerifiedWebhookEvent,
} from "../src/server/payments/provider.js";

export type TestCalls = Record<string, unknown[][]>;

const DEFAULT_QUOTE_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const LINK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

export function createTestContext(options?: {
  providerConfigured?: boolean;
  verifiedPayment?: VerifiedProviderPayment;
  webhookEvent?: VerifiedWebhookEvent;
  requireSignature?: string;
  link?: Partial<PaymentLink>;
  linkStats?: Partial<import("../../src/contracts/index.js").PaymentLinkStats>;
  fxNow?: number;
  fxRates?: Record<string, number>;
  fxSourceTimestamp?: string;
  saveSnapshotFails?: boolean;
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
    STRIPE_SUCCESS_URL: "https://example.com/pay/success",
    STRIPE_CANCEL_URL: "https://example.com/pay/cancel",
    PAYSTACK_ENABLED_CURRENCIES: "NGN,USD,GHS,ZAR,KES",
    PLATFORM_COMMISSION_RATE_BPS: "250",
  });

  const logger = pino({ level: "silent" });
  const calls: TestCalls = {};

  const identities: Record<string, { id: string; email: string; emailVerified: boolean }> = {
    "customer-token": {
      id: "11111111-1111-1111-1111-111111111111",
      email: "customer@example.com",
      emailVerified: true,
    },
    "other-customer-token": {
      id: "22222222-2222-2222-2222-222222222222",
      email: "other@example.com",
      emailVerified: true,
    },
    "admin-token": {
      id: "33333333-3333-3333-3333-333333333333",
      email: "admin@example.com",
      emailVerified: true,
    },
    "unverified-token": {
      id: "44444444-4444-4444-4444-444444444444",
      email: "unverified@example.com",
      emailVerified: false,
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
    status: "pending",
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
    imageUrl: null,
    amountMinor: 5000,
    currency: "USD",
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
    paystackMinimumMinor: 200,
    consumedPaymentId: null,
  });

  let latestSnapshot: StoredExchangeRateSnapshot | null = null;
  let accountSettings: import("../src/contracts/index.js").AccountSettings = {
    payoutCurrency: "USD",
    timezone: "UTC",
    notificationsEnabled: true,
    notificationPreferences: {
      successfulPayments: true,
      failedPayments: true,
      pendingPayments: true,
      accountUpdates: true,
      securityAlerts: true,
      email: true,
      inApp: true,
    },
    updatedAt: null,
  };
  const events = new Set<string>();
  let paymentSequence = 0;
  const uploads = new Map<string, import("../src/server/data/types.js").CheckoutUploadRecord>();
  const submissions: Array<Record<string, unknown>> = [];
  const createdPayments: Array<Record<string, unknown>> = [];
  let uploadSequence = 0;
  let submissionSequence = 0;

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
    getPayoutAccount: async () => ({ hasAccount: false, payout: null }),
    listTransactions: async (ownerId) => {
      calls.listTransactions = [...(calls.listTransactions ?? []), [ownerId]];
      return { items: [], total: 0 };
    },
    listPaymentLinks: async () => ({ items: [], total: 0 }),
    listCustomers: async () => ({ items: [], total: 0 }),
    listPayouts: async () => ({ items: [], total: 0 }),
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
    adminGetPlatformSettings: async () => ({
      commissionRateBps: 250,
      defaultCurrency: "USD",
      payoutsEnabled: false,
      updatedAt: null,
    }),
    getPaymentLink: async (ownerId, id) =>
      ownerId === identities["customer-token"]!.id && id === link.id ? link : null,
    getPublicPaymentLink: async (code) =>
      code === link.code
        ? {
            link,
            businessName: "Test Business",
            ownerId: identities["customer-token"]!.id,
          }
        : null,
    createPaymentLink: async (ownerId, input) => {
      const created = { ...link, ...(input as Record<string, unknown>) } as PaymentLink;
      return created;
    },
    updatePaymentLink: async (ownerId, id, patch) => {
      if (ownerId !== identities["customer-token"]!.id || id !== link.id) return null;
      return { ...link, ...(patch as Record<string, unknown>) } as PaymentLink;
    },
    deletePaymentLink: async (ownerId, id) =>
      ownerId === identities["customer-token"]!.id && id === link.id,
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
    listPaymentLinkPayments: async () => ({ items: [], total: 0 }),
    listPaymentLinkAudit: async () => [],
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
        paystackMinimumMinor: 200,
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
        return { id: "event-existing", duplicate: true };
      }
      events.add(event.providerEventId);
      return { id: "event-new", duplicate: false };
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
    },
    setPaymentCheckout: async (input) => {
      calls.setPaymentCheckout = [...(calls.setPaymentCheckout ?? []), [input]];
    },
    createCommission: async (input) => {
      calls.createCommission = [...(calls.createCommission ?? []), [input]];
    },
    finishProviderEvent: async (input) => {
      calls.finishProviderEvent = [
        ...(calls.finishProviderEvent ?? []),
        [input],
      ];
    },
    audit: async (input) => {
      calls.audit = [...(calls.audit ?? []), [input]];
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
    name: "stripe",
    configured: options?.providerConfigured ?? true,
    async initializePayment() {
      return {
        providerPaymentId: "cs_test_session",
        checkoutUrl: "https://checkout.example.com/cs_test_session",
      };
    },
    async verifyPayment() {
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
    async refund() {
      return { providerRefundId: "re_test_123", status: "succeeded" };
    },
  };

  const paymentService = new PaymentService(config, store, provider, logger);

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
  };
}
