import "dotenv/config";
import { createServer } from "node:http";
import { createApp, type AppServices } from "./app.js";
import { SupabaseAuthService } from "./auth/auth-service.js";
import { ConfigurationError, loadConfig } from "./config.js";
import { SupabaseDataStore } from "./data/supabase-store.js";
import { createLogger } from "./logger.js";
import { createPaymentProvider } from "./payments/provider-factory.js";
import { OpenErApiRateProvider } from "./payments/currency-provider.js";
import { CurrencyService } from "./payments/currency-service.js";
import { PaymentService } from "./payments/payment-service.js";
import { DataStoreSettlementService } from "./payments/settlement.js";

function bootstrap(): AppServices {
  const config = loadConfig();
  const logger = createLogger(config);

  const auth = config.supabase.configured
    ? new SupabaseAuthService(config, logger)
    : null;
  const store = config.supabase.configured
    ? new SupabaseDataStore(config, logger)
    : null;
  const provider = createPaymentProvider(config, logger);
  const paymentService = store
    ? new PaymentService(config, store, provider, logger)
    : null;
  const currencyService = new CurrencyService(
    config,
    new OpenErApiRateProvider(config.fx.baseUrl, logger),
    store,
    logger,
  );
  const settlementService = store ? new DataStoreSettlementService(store) : null;

  return {
    config,
    logger,
    auth,
    store,
    provider,
    paymentService,
    currencyService,
    settlementService,
  };
}

try {
  const services = bootstrap();
  const app = createApp(services);
  const server = createServer(app);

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
      services.logger.info("SHONAX API stopped");
      process.exit(0);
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
