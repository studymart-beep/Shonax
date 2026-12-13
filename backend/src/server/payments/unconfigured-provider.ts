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
      "Payments are temporarily unavailable. Please try again later.",
    );
  }

  async verifyPayment(): Promise<never> {
    throw ApiError.providerUnconfigured(
      "Payments are temporarily unavailable. Please try again later.",
    );
  }

  async verifyWebhook(): Promise<never> {
    throw ApiError.providerUnconfigured(
      "Payment notifications are not available right now.",
    );
  }

  async refund(): Promise<never> {
    throw ApiError.providerUnconfigured(
      "Refunds are temporarily unavailable. Please try again later.",
    );
  }
}
