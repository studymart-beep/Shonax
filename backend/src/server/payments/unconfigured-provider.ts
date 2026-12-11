import { ApiError } from "../errors.js";
import type { PaymentProvider } from "./provider.js";

/**
 * Fail-closed provider used until a payment provider is selected and its
 * credentials are supplied. It never simulates a charge or a successful
 * payment.
 */
export class UnconfiguredPaymentProvider implements PaymentProvider {
  readonly name = "none";
  readonly configured = false;

  async initializePayment(): Promise<never> {
    throw ApiError.providerUnconfigured(
      "No payment provider is configured. Payment initialization is unavailable.",
    );
  }

  async verifyPayment(): Promise<never> {
    throw ApiError.providerUnconfigured(
      "No payment provider is configured. Payment verification is unavailable.",
    );
  }

  async verifyWebhook(): Promise<never> {
    throw ApiError.providerUnconfigured(
      "No payment provider is configured. Webhook verification is unavailable.",
    );
  }

  async refund(): Promise<never> {
    throw ApiError.providerUnconfigured(
      "No payment provider is configured. Refunds are unavailable.",
    );
  }
}
