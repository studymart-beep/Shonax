import type { PaymentStatus } from "../../contracts/index.js";
import type { AppConfig } from "../config.js";
import type { DataStore, PublicPaymentLinkRecord, StoredPayment } from "../data/types.js";
import { ApiError } from "../errors.js";
import type { Logger } from "../logger.js";
import { calculateCommissionMinor } from "./commission.js";
import type { PaymentProvider } from "./provider.js";
import { generatePaymentReference } from "./references.js";

export type GuestCheckoutInput = {
  name: string;
  email: string;
  phone: string | null;
};

export type WebhookResult = {
  received: true;
  duplicate: boolean;
  ignored: boolean;
  paymentStatus: PaymentStatus | null;
};

export class PaymentService {
  constructor(
    private readonly config: AppConfig,
    private readonly store: DataStore,
    private readonly provider: PaymentProvider,
    private readonly logger: Logger,
  ) {}

  async initializeGuestCheckout(
    publicLink: PublicPaymentLinkRecord,
    input: GuestCheckoutInput,
    idempotencyKey: string | null,
  ) {
    const { link, ownerId } = publicLink;

    if (link.status !== "active") {
      throw ApiError.conflict("This payment link is not accepting payments.");
    }

    if (!this.provider.configured) {
      throw ApiError.providerUnconfigured(
        "Payments are not available yet because no payment provider is configured.",
      );
    }

    const customerId = await this.store.findOrCreateCustomer(ownerId, {
      ownerId,
      name: input.name,
      email: input.email,
      phone: input.phone,
    });

    const reference = generatePaymentReference();
    const payment = await this.store.createPayment({
      ownerId,
      paymentLinkId: link.id,
      customerId,
      reference,
      provider: this.provider.name,
      amountMinor: link.amountMinor,
      currency: link.currency,
      status: "pending",
      customerName: input.name,
      customerEmail: input.email,
      customerPhone: input.phone,
      description: link.title,
      idempotencyKey,
    });

    if (payment.checkoutUrl && payment.providerPaymentId) {
      return {
        paymentId: payment.id,
        reference: payment.reference,
        status: payment.status,
        provider: payment.provider,
        checkoutUrl: payment.checkoutUrl,
        providerConfigured: true,
      };
    }

    if (!this.config.payments.successUrl || !this.config.payments.cancelUrl) {
      throw ApiError.providerUnconfigured(
        "Payment return URLs are not configured on this backend deployment.",
      );
    }

    try {
      const initialized = await this.provider.initializePayment({
        reference: payment.reference,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        description: link.title,
        customerEmail: payment.customerEmail,
        successUrl: this.config.payments.successUrl,
        cancelUrl: this.config.payments.cancelUrl,
      });

      await this.store.setPaymentCheckout({
        paymentId: payment.id,
        providerPaymentId: initialized.providerPaymentId,
        checkoutUrl: initialized.checkoutUrl,
      });

      return {
        paymentId: payment.id,
        reference: payment.reference,
        status: payment.status,
        provider: payment.provider,
        checkoutUrl: initialized.checkoutUrl,
        providerConfigured: true,
      };
    } catch (error) {
      this.logger.error(
        { err: error, paymentId: payment.id },
        "Payment initialization failed",
      );
      throw error;
    }
  }

  async processWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<WebhookResult> {
    const event = await this.provider.verifyWebhook(rawBody, headers);

    const recorded = await this.store.recordProviderEvent({
      provider: this.provider.name,
      providerEventId: event.providerEventId,
      eventType: event.eventType,
      payload: event.payload,
      signatureVerified: true,
    });

    if (recorded.duplicate) {
      return {
        received: true,
        duplicate: true,
        ignored: false,
        paymentStatus: null,
      };
    }

    try {
      const payment = event.paymentReference
        ? await this.store.getPaymentByReference(event.paymentReference)
        : event.providerPaymentId
          ? await this.store.getPaymentByProviderReference(
              this.provider.name,
              event.providerPaymentId,
            )
          : null;

      if (!payment) {
        await this.store.finishProviderEvent(
          recorded.id,
          "failed",
          "No matching SHONAX payment was found.",
        );
        return {
          received: true,
          duplicate: false,
          ignored: true,
          paymentStatus: null,
        };
      }

      const providerPaymentId =
        event.providerPaymentId ?? payment.providerPaymentId;

      if (!providerPaymentId) {
        await this.store.finishProviderEvent(
          recorded.id,
          "failed",
          "The webhook did not include a provider payment reference.",
        );
        return {
          received: true,
          duplicate: false,
          ignored: true,
          paymentStatus: null,
        };
      }

      const verified = await this.provider.verifyPayment(providerPaymentId);

      if (
        verified.amountMinor !== payment.amountMinor ||
        verified.currency.toUpperCase() !== payment.currency.toUpperCase()
      ) {
        this.logger.error(
          {
            paymentId: payment.id,
            expectedAmountMinor: payment.amountMinor,
            verifiedAmountMinor: verified.amountMinor,
            expectedCurrency: payment.currency,
            verifiedCurrency: verified.currency,
          },
          "Verified payment amount does not match the SHONAX payment",
        );
        await this.store.markPaymentVerified({
          paymentId: payment.id,
          status: "failed",
          providerPaymentId: verified.providerPaymentId,
          providerStatus: "amount_or_currency_mismatch",
        });
        await this.store.finishProviderEvent(
          recorded.id,
          "failed",
          "Verified amount or currency did not match.",
        );
        return {
          received: true,
          duplicate: false,
          ignored: false,
          paymentStatus: "failed",
        };
      }

      await this.store.markPaymentVerified({
        paymentId: payment.id,
        status: verified.status,
        providerPaymentId: verified.providerPaymentId,
        providerStatus: verified.providerStatus,
      });

      if (verified.status === "successful" && payment.status !== "successful") {
        let rateBps = this.config.commissionRateBps;
        try {
          const settings = await this.store.adminGetPlatformSettings();
          rateBps = settings.commissionRateBps;
        } catch {
          // Use the configured default when platform settings are unavailable.
        }

        await this.store.createCommission({
          paymentId: payment.id,
          ownerId: payment.ownerId,
          rateBps,
          amountMinor: calculateCommissionMinor(payment.amountMinor, rateBps),
          currency: payment.currency,
        });
      }

      await this.store.finishProviderEvent(recorded.id, "processed");

      await this.store.audit({
        actorId: null,
        actorRole: "system",
        action: "payment.webhook.processed",
        resourceType: "payment",
        resourceId: payment.id,
        metadata: {
          provider: this.provider.name,
          eventType: event.eventType,
          status: verified.status,
        },
        ipAddress: null,
        userAgent: null,
      });

      return {
        received: true,
        duplicate: false,
        ignored: false,
        paymentStatus: verified.status,
      };
    } catch (error) {
      await this.store.finishProviderEvent(
        recorded.id,
        "failed",
        error instanceof Error ? error.message : "Webhook processing failed.",
      );
      throw error;
    }
  }

  async reconcile(payment: StoredPayment): Promise<PaymentStatus> {
    if (!payment.providerPaymentId) {
      throw ApiError.conflict("This payment has no provider reference to reconcile.");
    }

    const verified = await this.provider.verifyPayment(payment.providerPaymentId);
    await this.store.markPaymentVerified({
      paymentId: payment.id,
      status: verified.status,
      providerPaymentId: verified.providerPaymentId,
      providerStatus: verified.providerStatus,
    });
    return verified.status;
  }
}
