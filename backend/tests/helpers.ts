import pino from "pino";
import type { DataStore, StoredPayment } from "../src/server/data/types.js";
import { createApp, type AppServices } from "../src/server/app.js";
import { loadConfig } from "../src/server/config.js";
import { ApiError } from "../src/server/errors.js";
import type { AuthService } from "../src/server/auth/auth-service.js";
import { PaymentService } from "../src/server/payments/payment-service.js";
import type {
  PaymentProvider,
  VerifiedProviderPayment,
  VerifiedWebhookEvent,
} from "../src/server/payments/provider.js";

export type TestCalls = Record<string, unknown[][]>;

export function createTestContext(options?: {
  providerConfigured?: boolean;
  verifiedPayment?: VerifiedProviderPayment;
  webhookEvent?: VerifiedWebhookEvent;
  requireSignature?: string;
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
    paymentLinkId: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
    customerId: null,
    reference: "shx_test_reference",
    provider: "stripe",
    providerPaymentId: "pi_test_123",
    providerStatus: "requires_payment_method",
    checkoutUrl: "https://checkout.example.com/session",
    amountMinor: 5000,
    currency: "USD",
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

  const events = new Set<string>();

  const storeMethods: Record<string, (...args: unknown[]) => Promise<unknown>> = {
    checkHealth: async () => true,
    getAccountSettings: async () => ({
      payoutCurrency: "USD",
      timezone: "UTC",
      notificationsEnabled: true,
      updatedAt: null,
    }),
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
    getPublicPaymentLink: async () => ({
      link: {
        id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
        code: "lnk_test",
        title: "Test link",
        description: null,
        amountMinor: 5000,
        currency: "USD",
        status: "active",
        customFields: [],
        expiresAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      businessName: "Test Business",
      ownerId: identities["customer-token"]!.id,
    }),
    recordProviderEvent: async (input) => {
      const event = input as { providerEventId: string };
      if (events.has(event.providerEventId)) {
        return { id: "event-existing", duplicate: true };
      }
      events.add(event.providerEventId);
      return { id: "event-new", duplicate: false };
    },
    getPaymentByReference: async () => payment,
    getPaymentByProviderReference: async () => payment,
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

  const services: AppServices = {
    config,
    logger,
    auth,
    store,
    provider,
    paymentService,
    settlementService: null,
  };

  return {
    app: createApp(services),
    services,
    calls,
    payment,
    store,
    provider,
    config,
    identities,
  };
}
