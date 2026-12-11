import { z } from "zod";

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
  ENABLE_API_DOCS: booleanish.default(true),

  SUPABASE_URL: optionalUrl,
  SUPABASE_ANON_KEY: z.string().trim().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().optional(),

  PAYMENT_PROVIDER: z.enum(["none", "stripe"]).default("none"),
  STRIPE_SECRET_KEY: z.string().trim().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().trim().optional(),
  STRIPE_SUCCESS_URL: optionalUrl,
  STRIPE_CANCEL_URL: optionalUrl,

  PLATFORM_COMMISSION_RATE_BPS: z.coerce
    .number()
    .int()
    .min(0)
    .max(10_000)
    .default(0),
  DEFAULT_CURRENCY: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, "must be a three-letter ISO currency code")
    .transform((value) => value.toUpperCase())
    .default("USD"),
  DEFAULT_TIMEZONE: z.string().trim().default("UTC"),

  DATABASE_HEALTH_TIMEOUT_MS: z.coerce.number().int().min(500).default(5_000),
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(1000).default(10_000),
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
  apiDocsEnabled: boolean;
  supabase: {
    url: string | null;
    anonKey: string | null;
    serviceRoleKey: string | null;
    configured: boolean;
  };
  payments: {
    provider: "none" | "stripe";
    stripeSecretKey: string | null;
    stripeWebhookSecret: string | null;
    successUrl: string | null;
    cancelUrl: string | null;
    configured: boolean;
  };
  commissionRateBps: number;
  defaultCurrency: string;
  defaultTimezone: string;
  databaseHealthTimeoutMs: number;
  shutdownTimeoutMs: number;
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

  if (value.PAYMENT_PROVIDER === "stripe") {
    if (!value.STRIPE_SECRET_KEY || !value.STRIPE_WEBHOOK_SECRET) {
      // The API can still start and report payments as unconfigured. The
      // provider adapter will fail closed until both values are supplied.
    }
  }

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
      successUrl: value.STRIPE_SUCCESS_URL ?? null,
      cancelUrl: value.STRIPE_CANCEL_URL ?? null,
      configured:
        value.PAYMENT_PROVIDER === "stripe" &&
        Boolean(value.STRIPE_SECRET_KEY && value.STRIPE_WEBHOOK_SECRET),
    },
    commissionRateBps: value.PLATFORM_COMMISSION_RATE_BPS,
    defaultCurrency: value.DEFAULT_CURRENCY,
    defaultTimezone: value.DEFAULT_TIMEZONE,
    databaseHealthTimeoutMs: value.DATABASE_HEALTH_TIMEOUT_MS,
    shutdownTimeoutMs: value.SHUTDOWN_TIMEOUT_MS,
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
    apiDocsEnabled: config.apiDocsEnabled,
    corsOriginCount: config.corsOrigins.length,
  };
}
