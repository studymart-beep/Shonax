import { z } from "zod";
import {
  DEFAULT_PROCESSING_FEE_SCHEDULES,
  type ProcessingFeeSchedule,
} from "./payments/processing-fee.js";

const booleanish = z
  .union([z.boolean(), z.string()])
  .transform((value) => {
    if (typeof value === "boolean") return value;
    return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
  });

const optionalUrl = z
  .string()
  .trim()
  .url("must be a valid absolute URL")
  .optional()
  .or(z.literal("").transform(() => undefined));

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  CORS_ORIGINS: z.string().default("http://localhost:3000,http://localhost:3001"),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(1),
  BODY_LIMIT: z.string().default("256kb"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
  PUBLIC_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(30),
  // Registration attempts are limited per normalized email first, with a
  // generous shared-IP guard second so one person's retries (or a whole
  // Wi-Fi network) cannot block unrelated users.
  REGISTRATION_EMAIL_LIMIT: z.coerce.number().int().min(1).default(5),
  REGISTRATION_EMAIL_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .default(15 * 60_000),
  REGISTRATION_IP_LIMIT: z.coerce.number().int().min(1).default(60),
  REGISTRATION_IP_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .default(15 * 60_000),
  // Optional Redis read-model cache. Without REDIS_URL the API runs exactly
  // as before against Supabase (no in-memory fallback in production).
  // Upstash (and any TLS endpoint) must use the rediss:// scheme; ioredis
  // enables TLS from the URL scheme, so certificates are verified normally.
  REDIS_URL: z
    .string()
    .trim()
    .min(1)
    .regex(/^rediss?:\/\//, "must be a redis:// or rediss:// connection URL")
    .optional(),
  CACHE_ENABLED: booleanish.default(true),
  CACHE_NAMESPACE: z.string().trim().min(1).default("shonax:v1"),
  // API docs are an operator aid and are off unless explicitly enabled.
  ENABLE_API_DOCS: booleanish.default(false),

  SUPABASE_URL: optionalUrl,
  SUPABASE_ANON_KEY: z.string().trim().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().optional(),

  PAYMENT_PROVIDER: z.enum(["none", "stripe", "paystack"]).default("none"),
  STRIPE_SECRET_KEY: z.string().trim().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().trim().optional(),
  STRIPE_SUCCESS_URL: optionalUrl,
  STRIPE_CANCEL_URL: optionalUrl,

  PAYSTACK_SECRET_KEY: z.string().trim().optional(),
  PAYSTACK_PUBLIC_KEY: z.string().trim().optional(),
  PAYSTACK_MODE: z.enum(["test", "live"]).default("test"),
  PAYSTACK_WEBHOOK_SECRET: z.string().trim().optional(),
  PAYSTACK_CALLBACK_URL: optionalUrl,
  PAYSTACK_CANCEL_URL: optionalUrl,
  PAYSTACK_ENABLED_CURRENCIES: z.string().trim().default("NGN"),
  // The customer pays the Paystack processing fee: it is added on top of the
  // merchant amount. Set to false only for a deliberate exception.
  PAYSTACK_FEE_PASSTHROUGH: booleanish.default(true),
  // JSON object keyed by currency. Missing currencies fail closed at checkout
  // instead of silently making SHONAX or the merchant absorb the fee.
  PAYSTACK_FEE_SCHEDULE: z.string().trim().optional(),

  FX_PROVIDER: z.enum(["open-er-api"]).default("open-er-api"),
  FX_BASE_URL: optionalUrl,
  FX_STALE_AFTER_MINUTES: z.coerce.number().int().min(5).max(10_080).default(1_560),
  FX_CACHE_TTL_MINUTES: z.coerce.number().int().min(1).max(1_440).default(60),
  FX_QUOTE_TTL_SECONDS: z.coerce.number().int().min(60).max(3_600).default(900),
  FX_MARKUP_BPS: z.coerce.number().int().min(0).max(1_000).default(0),

  PLATFORM_COMMISSION_RATE_BPS: z.coerce
    .number()
    .int()
    .min(0)
    .max(10_000)
    // SHONAX's single commission model is 1% (100 bps). The database
    // `platform_settings` row is the runtime source of truth; this env
    // value is the fallback when that row is missing/unreadable.
    .default(100),
  DEFAULT_CURRENCY: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, "must be a three-letter ISO currency code")
    .transform((value) => value.toUpperCase())
    .default("NGN"),
  DEFAULT_TIMEZONE: z.string().trim().default("UTC"),

  DATABASE_HEALTH_TIMEOUT_MS: z.coerce.number().int().min(500).default(5_000),
  PAYMENT_RECONCILIATION_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(10_000)
    .default(300_000),
  PAYOUT_RECONCILIATION_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(30_000)
    .default(900_000),
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(1000).default(10_000),

  SUPABASE_CHECKOUT_BUCKET: z.string().trim().default("checkout-uploads"),
  CHECKOUT_UPLOAD_MAX_MB: z.coerce.number().int().min(1).max(25).default(10),
  CHECKOUT_UPLOAD_ALLOWED_TYPES: z
    .string()
    .trim()
    .default("application/pdf"),
  CHECKOUT_UPLOAD_URL_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .max(3_600)
    .default(900),
  CHECKOUT_UPLOAD_RETENTION_HOURS: z.coerce
    .number()
    .int()
    .min(1)
    .max(168)
    .default(24),
  PUBLIC_UPLOAD_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),

  EMAIL_PROVIDER: z.enum(["none", "resend"]).default("none"),
  RESEND_API_KEY: z.string().trim().optional(),
  EMAIL_FROM: z.string().trim().max(320).optional(),
  EMAIL_REPLY_TO: z.string().trim().max(320).optional(),
  NOTIFICATION_SITE_URL: optionalUrl,
  NOTIFICATION_RETRY_MAX_ATTEMPTS: z.coerce
    .number()
    .int()
    .min(1)
    .max(10)
    .default(5),
  NOTIFICATION_RETRY_BASE_DELAY_MS: z.coerce
    .number()
    .int()
    .min(1_000)
    .max(3_600_000)
    .default(60_000),
  NOTIFICATION_WORKER_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(5_000)
    .max(3_600_000)
    .default(60_000),
  MFA_RECOVERY_CODE_COUNT: z.coerce.number().int().min(5).max(20).default(10),
  MFA_RECOVERY_LIMIT: z.coerce.number().int().min(1).default(5),
  MFA_RECOVERY_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .default(15 * 60_000),
});

export type AppConfig = {
  env: "development" | "test" | "production";
  isProduction: boolean;
  port: number;
  logLevel: string;
  corsOrigins: string[];
  trustProxy: number;
  bodyLimit: string;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  publicRateLimitMax: number;
  registration: {
    emailLimit: number;
    emailWindowMs: number;
    ipLimit: number;
    ipWindowMs: number;
  };
  cache: {
    enabled: boolean;
    redisUrl: string | null;
    namespace: string;
  };
  apiDocsEnabled: boolean;
  supabase: {
    url: string | null;
    anonKey: string | null;
    serviceRoleKey: string | null;
    configured: boolean;
  };
  payments: {
    provider: "none" | "stripe" | "paystack";
    stripeSecretKey: string | null;
    stripeWebhookSecret: string | null;
    successUrl: string | null;
    cancelUrl: string | null;
    paystack: {
      secretKey: string | null;
      publicKey: string | null;
      mode: "test" | "live";
      webhookSecret: string | null;
      callbackUrl: string | null;
      cancelUrl: string | null;
      enabledCurrencies: string[];
      /** Whether the customer's charge includes the provider fee. */
      feePassThrough: boolean;
      /** Fee schedules keyed by uppercase charge currency. */
      feeSchedule: Record<string, ProcessingFeeSchedule>;
    };
    configured: boolean;
  };
  fx: {
    provider: "open-er-api";
    baseUrl: string;
    staleAfterMinutes: number;
    cacheTtlMinutes: number;
    quoteTtlSeconds: number;
    markupBps: number;
  };
  commissionRateBps: number;
  defaultCurrency: string;
  defaultTimezone: string;
  notifications: {
    provider: "none" | "resend";
    resendApiKey: string | null;
    from: string | null;
    replyTo: string | null;
    siteUrl: string;
    configured: boolean;
    retryMaxAttempts: number;
    retryBaseDelayMs: number;
    workerIntervalMs: number;
  };
  mfa: {
    recoveryCodeCount: number;
    recoveryLimit: number;
    recoveryWindowMs: number;
  };
  databaseHealthTimeoutMs: number;
  paymentReconciliationIntervalMs: number;
  payoutReconciliationIntervalMs: number;
  shutdownTimeoutMs: number;
  uploads: {
    bucket: string;
    maxFileSizeMb: number;
    allowedMimeTypes: string[];
    urlTtlSeconds: number;
    retentionHours: number;
    publicRateLimitMax: number;
  };
};

export class ConfigurationError extends Error {
  constructor(
    message: string,
    readonly issues: string[] = [],
  ) {
    super(message);
    this.name = "ConfigurationError";
  }
}

function parseOrigins(value: string): string[] {
  const origins = value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  for (const origin of origins) {
    if (origin === "*") {
      throw new ConfigurationError(
        "CORS_ORIGINS must list explicit frontend origins; wildcard origins are not allowed.",
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new ConfigurationError(`CORS_ORIGINS contains an invalid URL: ${origin}`);
    }

    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new ConfigurationError(
        `CORS_ORIGINS entries must use http or https: ${origin}`,
      );
    }

    if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
      throw new ConfigurationError(
        `CORS_ORIGINS entries must be origins without a path: ${origin}`,
      );
    }
  }

  if (origins.length === 0) {
    throw new ConfigurationError("CORS_ORIGINS must contain at least one origin.");
  }

  return [...new Set(origins.map((origin) => new URL(origin).origin))];
}

function parseCurrencyList(value: string, label: string): string[] {
  const currencies = value
    .split(",")
    .map((currency) => currency.trim().toUpperCase())
    .filter(Boolean);

  if (currencies.length === 0) {
    throw new ConfigurationError(`${label} must include at least one currency.`);
  }

  for (const currency of currencies) {
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new ConfigurationError(`${label} contains an invalid currency: ${currency}`);
    }
  }

  return [...new Set(currencies)];
}

const feeScheduleEntrySchema = z.object({
  percentBps: z.number().int().min(0).max(10_000),
  fixedMinor: z.number().int().min(0),
  capMinor: z.number().int().min(0).nullable().optional(),
  waiverBelowMinor: z.number().int().min(0).optional(),
});

/**
 * Parse PAYSTACK_FEE_SCHEDULE. The documented NGN schedule stays in place
 * unless the operator overrides it; other currencies must be configured
 * explicitly rather than guessed.
 */
function parseFeeSchedule(
  value: string | undefined,
): Record<string, ProcessingFeeSchedule> {
  const merged: Record<string, ProcessingFeeSchedule> = {
    ...DEFAULT_PROCESSING_FEE_SCHEDULES,
  };
  if (!value) return merged;

  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    throw new ConfigurationError(
      "PAYSTACK_FEE_SCHEDULE must be a JSON object keyed by currency code.",
    );
  }

  const parsed = z
    .record(z.string().regex(/^[A-Za-z]{3}$/), feeScheduleEntrySchema)
    .safeParse(raw);

  if (!parsed.success) {
    throw new ConfigurationError(
      "PAYSTACK_FEE_SCHEDULE is invalid.",
      parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    );
  }

  for (const [currency, entry] of Object.entries(parsed.data)) {
    merged[currency.toUpperCase()] = {
      percentBps: entry.percentBps,
      fixedMinor: entry.fixedMinor,
      capMinor: entry.capMinor ?? null,
      waiverBelowMinor: entry.waiverBelowMinor ?? 0,
    };
  }

  return merged;
}

function parseMimeList(value: string): string[] {
  const allowed = new Set(["application/pdf"]);
  const mimes = value
    .split(",")
    .map((mime) => mime.trim().toLowerCase())
    .filter(Boolean);

  if (mimes.length === 0) {
    throw new ConfigurationError(
      "CHECKOUT_UPLOAD_ALLOWED_TYPES must include at least one supported MIME type.",
    );
  }

  for (const mime of mimes) {
    if (!allowed.has(mime)) {
      throw new ConfigurationError(
        `CHECKOUT_UPLOAD_ALLOWED_TYPES contains an unsupported MIME type: ${mime}`,
      );
    }
  }

  return [...new Set(mimes)];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);

  if (!parsed.success) {
    throw new ConfigurationError(
      "Invalid SHONAX backend environment configuration.",
      parsed.error.issues.map(
        (issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`,
      ),
    );
  }

  const value = parsed.data;

  if (value.NODE_ENV === "production") {
    const missing: string[] = [];

    if (!value.SUPABASE_URL) missing.push("SUPABASE_URL");
    if (!value.SUPABASE_SERVICE_ROLE_KEY) missing.push("SUPABASE_SERVICE_ROLE_KEY");
    if (!value.CORS_ORIGINS.trim()) missing.push("CORS_ORIGINS");

    if (missing.length > 0) {
      throw new ConfigurationError(
        "Production requires the following environment variables.",
        missing,
      );
    }

    if (value.CORS_ORIGINS.includes("localhost") || value.CORS_ORIGINS.includes("127.0.0.1")) {
      throw new ConfigurationError(
        "Production CORS_ORIGINS must contain deployed frontend origins only.",
      );
    }
  }

  if (
    value.SUPABASE_SERVICE_ROLE_KEY &&
    value.SUPABASE_ANON_KEY &&
    value.SUPABASE_SERVICE_ROLE_KEY === value.SUPABASE_ANON_KEY
  ) {
    throw new ConfigurationError(
      "SUPABASE_SERVICE_ROLE_KEY must not equal the public anon key.",
    );
  }

  // SHONAX is NGN-only. The env value is still parsed so malformed
  // configuration is reported, but no other charge currency is ever enabled.
  parseCurrencyList(
    value.PAYSTACK_ENABLED_CURRENCIES,
    "PAYSTACK_ENABLED_CURRENCIES",
  );
  const paystackEnabledCurrencies = ["NGN"];

  if (value.PAYMENT_PROVIDER === "paystack" && value.PAYSTACK_SECRET_KEY) {
    if (value.PAYSTACK_MODE === "test" && value.PAYSTACK_SECRET_KEY.startsWith("sk_live_")) {
      throw new ConfigurationError(
        "PAYSTACK_MODE=test cannot be used with a live Paystack secret key.",
      );
    }
    if (value.PAYSTACK_MODE === "live" && value.PAYSTACK_SECRET_KEY.startsWith("sk_test_")) {
      throw new ConfigurationError(
        "PAYSTACK_MODE=live requires a live Paystack secret key.",
      );
    }
  }

  if (
    value.PAYSTACK_WEBHOOK_SECRET &&
    !value.PAYSTACK_WEBHOOK_SECRET.startsWith("whsec_")
  ) {
    throw new ConfigurationError(
      "PAYSTACK_WEBHOOK_SECRET must be the webhook signing secret that starts with whsec_.",
    );
  }

  if (value.EMAIL_PROVIDER === "resend") {
    const missingEmail: string[] = [];
    if (!value.RESEND_API_KEY) missingEmail.push("RESEND_API_KEY");
    if (!value.EMAIL_FROM) missingEmail.push("EMAIL_FROM");
    if (missingEmail.length > 0) {
      throw new ConfigurationError(
        "EMAIL_PROVIDER=resend requires the following environment variables.",
        missingEmail,
      );
    }
  }

  const notificationConfigured =
    value.EMAIL_PROVIDER === "resend" &&
    Boolean(value.RESEND_API_KEY && value.EMAIL_FROM);

  const paymentProviderConfigured =
    value.PAYMENT_PROVIDER === "stripe"
      ? Boolean(value.STRIPE_SECRET_KEY && value.STRIPE_WEBHOOK_SECRET)
      : value.PAYMENT_PROVIDER === "paystack"
        ? Boolean(
            value.PAYSTACK_SECRET_KEY &&
              (value.PAYSTACK_WEBHOOK_SECRET || value.PAYSTACK_SECRET_KEY),
          )
        : false;

  return {
    env: value.NODE_ENV,
    isProduction: value.NODE_ENV === "production",
    port: value.PORT,
    logLevel: value.LOG_LEVEL,
    corsOrigins: parseOrigins(value.CORS_ORIGINS),
    trustProxy: value.TRUST_PROXY,
    bodyLimit: value.BODY_LIMIT,
    rateLimitWindowMs: value.RATE_LIMIT_WINDOW_MS,
    rateLimitMax: value.RATE_LIMIT_MAX,
    publicRateLimitMax: value.PUBLIC_RATE_LIMIT_MAX,
    registration: {
      emailLimit: value.REGISTRATION_EMAIL_LIMIT,
      emailWindowMs: value.REGISTRATION_EMAIL_WINDOW_MS,
      ipLimit: value.REGISTRATION_IP_LIMIT,
      ipWindowMs: value.REGISTRATION_IP_WINDOW_MS,
    },
    cache: {
      enabled: value.CACHE_ENABLED,
      redisUrl: value.REDIS_URL ?? null,
      namespace: value.CACHE_NAMESPACE,
    },
    apiDocsEnabled: value.ENABLE_API_DOCS,
    supabase: {
      url: value.SUPABASE_URL ?? null,
      anonKey: value.SUPABASE_ANON_KEY ?? null,
      serviceRoleKey: value.SUPABASE_SERVICE_ROLE_KEY ?? null,
      configured: Boolean(value.SUPABASE_URL && value.SUPABASE_SERVICE_ROLE_KEY),
    },
    payments: {
      provider: value.PAYMENT_PROVIDER,
      stripeSecretKey: value.STRIPE_SECRET_KEY ?? null,
      stripeWebhookSecret: value.STRIPE_WEBHOOK_SECRET ?? null,
      successUrl:
        value.PAYMENT_PROVIDER === "paystack"
          ? value.PAYSTACK_CALLBACK_URL ?? null
          : value.STRIPE_SUCCESS_URL ?? null,
      cancelUrl:
        value.PAYMENT_PROVIDER === "paystack"
          ? value.PAYSTACK_CANCEL_URL ?? value.PAYSTACK_CALLBACK_URL ?? null
          : value.STRIPE_CANCEL_URL ?? null,
      paystack: {
        secretKey: value.PAYSTACK_SECRET_KEY ?? null,
        publicKey: value.PAYSTACK_PUBLIC_KEY ?? null,
        mode: value.PAYSTACK_MODE,
        webhookSecret: value.PAYSTACK_WEBHOOK_SECRET ?? null,
        callbackUrl: value.PAYSTACK_CALLBACK_URL ?? null,
        cancelUrl: value.PAYSTACK_CANCEL_URL ?? null,
        enabledCurrencies: paystackEnabledCurrencies,
        feePassThrough: value.PAYSTACK_FEE_PASSTHROUGH,
        feeSchedule: parseFeeSchedule(value.PAYSTACK_FEE_SCHEDULE),
      },
      configured: paymentProviderConfigured,
    },
    fx: {
      provider: value.FX_PROVIDER,
      baseUrl: value.FX_BASE_URL ?? "https://open.er-api.com/v6",
      staleAfterMinutes: value.FX_STALE_AFTER_MINUTES,
      cacheTtlMinutes: value.FX_CACHE_TTL_MINUTES,
      quoteTtlSeconds: value.FX_QUOTE_TTL_SECONDS,
      markupBps: value.FX_MARKUP_BPS,
    },
    commissionRateBps: value.PLATFORM_COMMISSION_RATE_BPS,
    // SHONAX is NGN-only; the env value is validated above but never
    // allowed to switch the platform to a foreign default currency.
    defaultCurrency: "NGN",
    defaultTimezone: value.DEFAULT_TIMEZONE,
    notifications: {
      provider: value.EMAIL_PROVIDER,
      resendApiKey: value.RESEND_API_KEY ?? null,
      from: value.EMAIL_FROM ?? null,
      replyTo: value.EMAIL_REPLY_TO ?? null,
      siteUrl:
        value.NOTIFICATION_SITE_URL ??
        value.STRIPE_SUCCESS_URL ??
        "http://localhost:3000",
      configured: notificationConfigured,
      retryMaxAttempts: value.NOTIFICATION_RETRY_MAX_ATTEMPTS,
      retryBaseDelayMs: value.NOTIFICATION_RETRY_BASE_DELAY_MS,
      workerIntervalMs: value.NOTIFICATION_WORKER_INTERVAL_MS,
    },
    mfa: {
      recoveryCodeCount: value.MFA_RECOVERY_CODE_COUNT,
      recoveryLimit: value.MFA_RECOVERY_LIMIT,
      recoveryWindowMs: value.MFA_RECOVERY_WINDOW_MS,
    },
    databaseHealthTimeoutMs: value.DATABASE_HEALTH_TIMEOUT_MS,
    paymentReconciliationIntervalMs: value.PAYMENT_RECONCILIATION_INTERVAL_MS,
    payoutReconciliationIntervalMs:
      value.PAYOUT_RECONCILIATION_INTERVAL_MS,
    shutdownTimeoutMs: value.SHUTDOWN_TIMEOUT_MS,
    uploads: {
      bucket: value.SUPABASE_CHECKOUT_BUCKET,
      maxFileSizeMb: value.CHECKOUT_UPLOAD_MAX_MB,
      allowedMimeTypes: parseMimeList(value.CHECKOUT_UPLOAD_ALLOWED_TYPES),
      urlTtlSeconds: value.CHECKOUT_UPLOAD_URL_TTL_SECONDS,
      retentionHours: value.CHECKOUT_UPLOAD_RETENTION_HOURS,
      publicRateLimitMax: value.PUBLIC_UPLOAD_RATE_LIMIT_MAX,
    },
  };
}

/** Safe configuration summary for health checks and logs. */
export function describeConfig(config: AppConfig) {
  return {
    environment: config.env,
    version: process.env.npm_package_version ?? "0.1.0",
    databaseConfigured: config.supabase.configured,
    paymentProvider: config.payments.provider,
    paymentProviderConfigured: config.payments.configured,
    notificationProvider: config.notifications.provider,
    notificationProviderConfigured: config.notifications.configured,
    paystackMode: config.payments.paystack.mode,
    fxProvider: config.fx.provider,
    apiDocsEnabled: config.apiDocsEnabled,
    cacheEnabled: config.cache.enabled,
    corsOriginCount: config.corsOrigins.length,
    uploadBucket: config.uploads.bucket,
  };
}
