import express, {
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
} from "express";
import "./types.js";
import { pinoHttp } from "pino-http";
import type { AppConfig } from "./config.js";
import type { DataStore } from "./data/types.js";
import { ApiError } from "./errors.js";
import type { Logger } from "./logger.js";
import { createAuthMiddleware } from "./middleware/auth.js";
import { corsMiddleware } from "./middleware/cors.js";
import { apiRateLimiter } from "./middleware/rate-limit.js";
import { requestId } from "./middleware/request-id.js";
import { securityHeaders } from "./middleware/security.js";
import type { AuthService } from "./auth/auth-service.js";
import type { MfaService } from "./auth/mfa-service.js";
import type { EmailProvider } from "./notifications/email-provider.js";
import type { NotificationService } from "./notifications/notification-service.js";
import type { PaymentProvider } from "./payments/provider.js";
import type { CurrencyService } from "./payments/currency-service.js";
import { PaymentService } from "./payments/payment-service.js";
import { PayoutSettlementService } from "./payments/payout-settlement.js";
import { DataStoreSettlementService } from "./payments/settlement.js";
import type { CheckoutStorage } from "./storage/checkout-storage.js";
import { sendError } from "./response.js";
import { createApiRouter } from "./routes/index.js";

export type AppServices = {
  config: AppConfig;
  logger: Logger;
  auth: AuthService | null;
  store: DataStore | null;
  provider: PaymentProvider;
  paymentService: PaymentService | null;
  currencyService: CurrencyService | null;
  settlementService: DataStoreSettlementService | null;
  payoutSettlementService?: PayoutSettlementService | null;
  storage?: CheckoutStorage | null;
  emailProvider?: EmailProvider | null;
  notificationService?: NotificationService | null;
  mfaService?: MfaService | null;
};

export function createApp(services: AppServices) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", services.config.trustProxy);

  app.use(requestId());
  app.use(
    pinoHttp({
      logger: services.logger,
      genReqId: (req) => (req as Request).requestId,
      customLogLevel: (_req, res, error) => {
        if (error || res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
      },
      customSuccessMessage: (req, res) =>
        `${req.method} ${req.url} ${res.statusCode}`,
      serializers: {
        req: (req) => ({
          id: req.id,
          method: req.method,
          url: req.url,
          remoteAddress: req.remoteAddress,
        }),
      },
    }),
  );
  app.use(securityHeaders(services.config));
  app.use(corsMiddleware(services.config));
  app.use(
    express.json({
      limit: services.config.bodyLimit,
      verify: (req, _res, buffer) => {
        (req as Request).rawBody = Buffer.from(buffer);
      },
    }),
  );
  // Every API endpoint accepts JSON only (or a signed raw webhook body), so
  // form-urlencoded parsing is deliberately not registered.
  app.use("/api/v1", apiRateLimiter(services.config));

  app.get("/health", (_req, res) => {
    res.status(200).json({
      status: "ok",
      service: "shonax-api",
      timestamp: new Date().toISOString(),
    });
  });

  const auth = createAuthMiddleware(services.auth);

  app.use(
    "/api/v1",
    createApiRouter({
      services,
      auth,
    }),
  );

  app.use((req, _res, next) => {
    next(ApiError.notFound(`No API route matches ${req.method} ${req.path}.`));
  });

  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    if (res.headersSent) return;

    if (error instanceof ApiError) {
      sendError(res, error.status, error.code, error.message, error.details);
      return;
    }

    if (error?.type === "entity.too.large") {
      sendError(res, 413, "payload_too_large", "The request body is too large.");
      return;
    }

    if (error instanceof SyntaxError && "body" in error) {
      sendError(res, 400, "bad_request", "The request body is not valid JSON.");
      return;
    }

    services.logger.error({ err: error }, "Unhandled API error");
    sendError(
      res,
      500,
      "internal_error",
      "An unexpected error occurred. No changes were confirmed.",
    );
  };

  app.use(errorHandler);

  return app;
}

/** Resolve the database store or fail closed with a 503. */
export function requireStore(services: AppServices): DataStore {
  if (!services.store) {
    throw ApiError.databaseUnavailable(
      "We're temporarily unable to load this information. Please try again later.",
    );
  }
  return services.store;
}

export function requirePaymentService(services: AppServices): PaymentService {
  if (!services.paymentService) {
    throw ApiError.unavailable(
      "Payments are temporarily unavailable. Please try again later.",
    );
  }
  return services.paymentService;
}

export function requireCurrencyService(services: AppServices): CurrencyService {
  if (!services.currencyService) {
    throw ApiError.unavailable(
      "We couldn't prepare your payment right now. Please try again later.",
    );
  }
  return services.currencyService;
}

export function requireCheckoutStorage(services: AppServices): CheckoutStorage {
  if (!services.storage?.configured) {
    throw ApiError.unavailable(
      "File upload is temporarily unavailable. Please try again later.",
    );
  }
  return services.storage;
}

export function requireNotificationService(
  services: AppServices,
): NotificationService {
  if (!services.notificationService) {
    throw ApiError.unavailable(
      "Notifications are temporarily unavailable. Please try again later.",
    );
  }
  return services.notificationService;
}

export function requireMfaService(services: AppServices): MfaService {
  if (!services.mfaService) {
    throw ApiError.unavailable(
      "Two-step verification settings are temporarily unavailable. Please try again later.",
    );
  }
  return services.mfaService;
}

export function requireAuthUser(req: Request) {
  if (!req.auth) {
    throw ApiError.unauthorized();
  }
  return req.auth;
}

export function auditActor(req: Request) {
  return {
    actorId: req.auth?.userId ?? null,
    actorRole: req.auth?.role ?? "anonymous",
    ipAddress: req.ip ?? null,
    userAgent: req.header("user-agent") ?? null,
  };
}

export const jsonOnly: RequestHandler = (req, _res, next) => {
  if (req.method !== "GET" && !req.is("application/json")) {
    return next(ApiError.badRequest("This endpoint requires a JSON request body."));
  }
  return next();
};
