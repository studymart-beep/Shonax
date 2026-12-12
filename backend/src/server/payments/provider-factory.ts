import type { AppConfig } from "../config.js";
import type { Logger } from "../logger.js";
import type { PaymentProvider } from "./provider.js";
import { PaystackPaymentProvider } from "./paystack-provider.js";
import { StripePaymentProvider } from "./stripe-provider.js";
import { UnconfiguredPaymentProvider } from "./unconfigured-provider.js";

export function createPaymentProvider(
  config: AppConfig,
  logger: Logger,
): PaymentProvider {
  if (config.payments.provider === "paystack") {
    return new PaystackPaymentProvider(config, logger);
  }
  if (config.payments.provider === "stripe") {
    return new StripePaymentProvider(config, logger);
  }

  return new UnconfiguredPaymentProvider();
}
