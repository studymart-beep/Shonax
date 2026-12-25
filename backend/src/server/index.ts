import "dotenv/config";
import { createServer } from "node:http";
import { createApp, type AppServices } from "./app.js";
import { SupabaseAuthService } from "./auth/auth-service.js";
import { MfaService } from "./auth/mfa-service.js";
import { ConfigurationError, loadConfig } from "./config.js";
import { SupabaseDataStore } from "./data/supabase-store.js";
import { createLogger } from "./logger.js";
import {
  createEmailProvider,
} from "./notifications/email-provider.js";
import { NotificationService } from "./notifications/notification-service.js";
import { createPaymentProvider } from "./payments/provider-factory.js";
import { OpenErApiRateProvider } from "./payments/currency-provider.js";
import { CurrencyService } from "./payments/currency-service.js";
import { PaymentService } from "./payments/payment-service.js";
import { PayoutSettlementService } from "./payments/payout-settlement.js";
import { DataStoreSettlementService } from "./payments/settlement.js";
import { SupabaseCheckoutStorage } from "./storage/checkout-storage.js";
import { configureCache, getCache } from "./cache/index.js";

function bootstrap(): AppServices {
  const config = loadConfig();
  const logger = createLogger(config);

  configureCache({
    enabled: config.cache.enabled,
    redisUrl: config.cache.redisUrl,
    namespace: config.cache.namespace,
    logger,
  });

  const auth = config.supabase.configured
    ? new SupabaseAuthService(config, logger)
    : null;
  const store = config.supabase.configured
    ? new SupabaseDataStore(config, logger)
    : null;
  const provider = createPaymentProvider(config, logger);
  const emailProvider = createEmailProvider(config);
  const notificationService = store
    ? new NotificationService(store, emailProvider, logger, {
        siteUrl: config.notifications.siteUrl,
        retryMaxAttempts: config.notifications.retryMaxAttempts,
        retryBaseDelayMs: config.notifications.retryBaseDelayMs,
      })
    : null;
  const paymentService = store
    ? new PaymentService(
        config,
        store,
        provider,
        logger,
        notificationService,
      )
    : null;
  const mfaService = store
    ? new MfaService(store, auth, notificationService, logger, {
        recoveryCodeCount: config.mfa.recoveryCodeCount,
      })
    : null;
  const currencyService = new CurrencyService(
    config,
    new OpenErApiRateProvider(config.fx.baseUrl, logger),
    store,
    logger,
  );
  const settlementService = store ? new DataStoreSettlementService(store) : null;
  const payoutSettlementService = store
    ? new PayoutSettlementService(
        store,
        provider,
        notificationService,
        logger,
      )
    : null;
  const storage = config.supabase.configured
    ? new SupabaseCheckoutStorage(config, logger)
    : null;

  return {
    config,
    logger,
    auth,
    store,
    provider,
    paymentService,
    currencyService,
    settlementService,
    payoutSettlementService,
    storage,
    emailProvider,
    notificationService,
    mfaService,
  };
}

try {
  const services = bootstrap();
  const app = createApp(services);
  const server = createServer(app);

  // Abandoned guest checkouts leave pending uploads behind. Sweep expired
  // pending objects periodically so private files do not accumulate forever.
  if (services.store && services.storage) {
    const cleanupExpiredUploads = async () => {
      try {
        const rows = await services.store!.listExpiredPendingUploads(
          new Date().toISOString(),
          100,
        );
        for (const row of rows) {
          await services.storage!.remove([row.storagePath]).catch(() => undefined);
          await services.store!.deleteCheckoutUpload(row.id).catch(() => undefined);
        }
        if (rows.length > 0) {
          services.logger.info({ count: rows.length }, "Cleaned expired checkout uploads");
        }
      } catch (error) {
        services.logger.warn({ err: error }, "Expired checkout upload cleanup failed");
      }
    };
    void cleanupExpiredUploads();
    const timer = setInterval(() => void cleanupExpiredUploads(), 60 * 60 * 1000);
    timer.unref();
  }

  // Retry queued notification emails. When no email provider is configured the
  // service records deliveries as not_configured and this loop is skipped.
  if (services.notificationService && services.emailProvider?.configured) {
    const processNotifications = async () => {
      try {
        const processed = await services.notificationService!.processDueDeliveries(
          25,
        );
        if (processed > 0) {
          services.logger.info(
            { processed },
            "Processed due notification deliveries",
          );
        }
      } catch (error) {
        services.logger.warn(
          { err: error },
          "Notification delivery worker failed",
        );
      }
    };
    void processNotifications();
    const timer = setInterval(
      () => void processNotifications(),
      services.config.notifications.workerIntervalMs,
    );
    timer.unref();
  }

  // Pending-payment reconciliation sweep: re-verify recent non-terminal
  // payments against the provider so a missed/failed webhook (or a
  // customer who never returns from hosted checkout, e.g. after a bank
  // transfer) cannot strand a payment in Pending forever.
  if (services.paymentService && services.provider.configured) {
    const reconcilePending = async () => {
      try {
        const changed =
          await services.paymentService!.reconcilePendingPayments(25);
        if (changed > 0) {
          services.logger.info(
            { changed },
            "Pending payment reconciliation updated payments",
          );
        }
      } catch (error) {
        services.logger.warn(
          { err: error },
          "Pending payment reconciliation sweep failed",
        );
      }
    };
    void reconcilePending();
    const timer = setInterval(
      () => void reconcilePending(),
      services.config.paymentReconciliationIntervalMs,
    );
    timer.unref();
  }

  // Merchant settlement reconciliation: read Paystack's authoritative
  // settlement records for each merchant subaccount and mark the existing
  // payout ledger rows paid. This never initiates a transfer.
  if (services.payoutSettlementService && services.provider.configured) {
    const reconcileSettlements = async () => {
      try {
        const result = await services.payoutSettlementService!.reconcile(20);
        if (result.settled > 0 || result.errors > 0) {
          services.logger.info(
            {
              settled: result.settled,
              alreadySettled: result.alreadySettled,
              skipped: result.skipped,
              errors: result.errors,
            },
            "Payout settlement reconciliation finished",
          );
        }
      } catch (error) {
        services.logger.warn(
          { err: error },
          "Payout settlement reconciliation sweep failed",
        );
      }
    };
    void reconcileSettlements();
    const timer = setInterval(
      () => void reconcileSettlements(),
      services.config.payoutReconciliationIntervalMs,
    );
    timer.unref();
  }

  server.listen(services.config.port, "0.0.0.0", () => {
    services.logger.info(
      {
        port: services.config.port,
        environment: services.config.env,
        databaseConfigured: services.config.supabase.configured,
        paymentProvider: services.provider.name,
        paymentProviderConfigured: services.provider.configured,
      },
      "SHONAX API listening",
    );
  });

  let shuttingDown = false;

  function shutdown(signal: string) {
    if (shuttingDown) return;
    shuttingDown = true;

    services.logger.info({ signal }, "Shutting down SHONAX API");

    const timer = setTimeout(() => {
      services.logger.error("Graceful shutdown timed out; forcing exit");
      process.exit(1);
    }, services.config.shutdownTimeoutMs);
    timer.unref();

    server.close((error) => {
      clearTimeout(timer);
      if (error) {
        services.logger.error({ err: error }, "HTTP server close failed");
        process.exit(1);
      }
      void getCache()
        .close()
        .finally(() => {
          services.logger.info("SHONAX API stopped");
          process.exit(0);
        });
    });
  }

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  process.on("unhandledRejection", (reason) => {
    services.logger.error({ err: reason }, "Unhandled promise rejection");
  });

  process.on("uncaughtException", (error) => {
    services.logger.fatal({ err: error }, "Uncaught exception");
    shutdown("uncaughtException");
  });
} catch (error) {
  if (error instanceof ConfigurationError) {
    console.error(`SHONAX API configuration error: ${error.message}`);
    for (const issue of error.issues) console.error(`- ${issue}`);
  } else {
    console.error("SHONAX API failed to start:", error);
  }
  process.exit(1);
}
