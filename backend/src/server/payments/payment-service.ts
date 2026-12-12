import type {
  PaymentLinkField,
  PaymentStatus,
  PublicPaymentStatus,
} from "../../contracts/index.js";
import type { AppConfig } from "../config.js";
import type {
  DataStore,
  FxQuoteRecord,
  PublicPaymentLinkRecord,
  StoredPayment,
} from "../data/types.js";
import { ApiError } from "../errors.js";
import type { Logger } from "../logger.js";
import { calculateCommissionMinor } from "./commission.js";
import type { PaymentProvider } from "./provider.js";
import { generatePaymentReference } from "./references.js";

export type GuestCheckoutInput = {
  name: string;
  email: string;
  phone: string | null;
  customFields: Record<string, string>;
};

function linkHasExpired(expiresAt: string | null): boolean {
  return Boolean(expiresAt && new Date(expiresAt).getTime() <= Date.now());
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+()\d\s.-]{5,40}$/;

/**
 * Validate buyer answers against the link's own field definitions. Unknown
 * keys are rejected so a browser cannot smuggle arbitrary data into a payment,
 * and required fields are enforced before a provider charge is created.
 */
function validateCustomFieldResponses(
  fields: PaymentLinkField[],
  responses: Record<string, string>,
): Record<string, string> {
  const definitions = new Map(fields.map((field) => [field.id, field]));

  for (const key of Object.keys(responses)) {
    if (!definitions.has(key)) {
      throw ApiError.badRequest(
        "One or more custom fields do not belong to this payment link.",
      );
    }
  }

  const cleaned: Record<string, string> = {};
  for (const field of fields) {
    const value = (responses[field.id] ?? "").trim();

    if (!value) {
      if (field.required) {
        throw ApiError.badRequest(`"${field.label}" is required.`);
      }
      continue;
    }

    if (value.length > 500) {
      throw ApiError.badRequest(`"${field.label}" must be 500 characters or fewer.`);
    }

    if (field.type === "email" && !EMAIL_PATTERN.test(value)) {
      throw ApiError.badRequest(`"${field.label}" must be a valid email address.`);
    }

    if (field.type === "tel" && !PHONE_PATTERN.test(value)) {
      throw ApiError.badRequest(`"${field.label}" must be a valid phone number.`);
    }

    cleaned[field.id] = value;
  }

  return cleaned;
}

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
    quote: FxQuoteRecord,
  ) {
    const { link, ownerId } = publicLink;

    if (link.status !== "active" || linkHasExpired(link.expiresAt)) {
      throw ApiError.conflict(
        link.status === "expired" || linkHasExpired(link.expiresAt)
          ? "This payment link has expired and is not accepting payments."
          : "This payment link is not accepting payments.",
      );
    }

    if (!this.provider.configured) {
      throw ApiError.providerUnconfigured(
        "Payments are not available yet because no payment provider is configured.",
      );
    }

    if (
      quote.paymentLinkId !== link.id ||
      quote.baseCurrency !== link.currency ||
      quote.baseAmountMinor !== link.amountMinor
    ) {
      throw new ApiError(
        409,
        "fx_quote_invalid",
        "The payment link changed after this quote was created. Refresh the amount and confirm again.",
      );
    }

    for (const [field, enabled, value] of [
      ["name", link.collectName, input.name],
      ["email", true, input.email],
      ["phone", link.collectPhone, input.phone],
    ] as const) {
      if (enabled && !value) {
        throw ApiError.badRequest(
          field === "email"
            ? "An email address is required for the payment receipt."
            : `The ${field} field is required for this payment link.`,
        );
      }
    }

    const customFieldResponses = validateCustomFieldResponses(
      link.customFields,
      input.customFields,
    );

    const customerId = await this.store.findOrCreateCustomer(ownerId, {
      ownerId,
      name: input.name || "Guest customer",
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
      amountMinor: quote.convertedAmountMinor,
      currency: quote.currency,
      baseAmountMinor: quote.baseAmountMinor,
      baseCurrency: quote.baseCurrency,
      fxQuoteId: quote.id,
      fxRate: quote.rate,
      fxRateSource: quote.source,
      fxRateAt: quote.sourceTimestamp,
      status: "pending",
      customerName: input.name || null,
      customerEmail: input.email,
      customerPhone: input.phone,
      description: link.title,
      idempotencyKey,
      customFieldResponses,
    });

    if (
      payment.currency !== quote.currency ||
      payment.amountMinor !== quote.convertedAmountMinor
    ) {
      throw ApiError.conflict(
        "This idempotency key was already used for a different amount or currency. Refresh and try again.",
      );
    }

    if (quote.consumedPaymentId && quote.consumedPaymentId !== payment.id) {
      throw new ApiError(
        409,
        "fx_quote_invalid",
        "This FX quote has already been used for another payment attempt.",
      );
    }

    if (!quote.consumedPaymentId) {
      const consumed = await this.store.consumeFxQuote(quote.id, payment.id);
      if (!consumed) {
        throw new ApiError(
          409,
          "fx_quote_invalid",
          "This FX quote has already been used for another payment attempt.",
        );
      }
    }

    if (payment.checkoutUrl && payment.providerPaymentId) {
      return this.checkoutResult(payment, quote);
    }

    if (!this.config.payments.successUrl) {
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
        cancelUrl: this.config.payments.cancelUrl ?? this.config.payments.successUrl,
      });

      await this.store.setPaymentCheckout({
        paymentId: payment.id,
        providerPaymentId: initialized.providerPaymentId,
        checkoutUrl: initialized.checkoutUrl,
      });

      return this.checkoutResult(payment, quote, initialized.checkoutUrl);
    } catch (error) {
      this.logger.error(
        { err: error, paymentId: payment.id },
        "Payment initialization failed",
      );
      throw error;
    }
  }

  private checkoutResult(
    payment: StoredPayment,
    quote: FxQuoteRecord,
    checkoutUrl: string | null = payment.checkoutUrl,
  ) {
    return {
      paymentId: payment.id,
      reference: payment.reference,
      status: payment.status,
      provider: payment.provider,
      checkoutUrl,
      providerConfigured: true,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      baseAmountMinor: quote.baseAmountMinor,
      baseCurrency: quote.baseCurrency,
      fxQuoteId: quote.id,
      rate: quote.rate,
      rateSource: quote.source,
      rateTimestamp: quote.sourceTimestamp,
    };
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

      const referenceMismatch =
        Boolean(verified.providerReference) &&
        verified.providerReference !== payment.reference;

      if (
        verified.amountMinor !== payment.amountMinor ||
        verified.currency.toUpperCase() !== payment.currency.toUpperCase() ||
        referenceMismatch
      ) {
        this.logger.error(
          {
            paymentId: payment.id,
            expectedAmountMinor: payment.amountMinor,
            verifiedAmountMinor: verified.amountMinor,
            expectedCurrency: payment.currency,
            verifiedCurrency: verified.currency,
            referenceMismatch,
          },
          "Verified payment does not match the SHONAX payment",
        );
        await this.store.markPaymentVerified({
          paymentId: payment.id,
          status: "failed",
          providerPaymentId: verified.providerPaymentId,
          providerStatus: "amount_currency_or_reference_mismatch",
          paymentMethod: verified.paymentMethod ?? null,
        });
        await this.store.finishProviderEvent(
          recorded.id,
          "failed",
          "Verified amount, currency or reference did not match.",
        );
        return {
          received: true,
          duplicate: false,
          ignored: false,
          paymentStatus: "failed",
        };
      }

      // Never downgrade a payment already verified as successful because of an
      // out-of-order or late non-success webhook.
      if (payment.status === "successful" && verified.status !== "successful") {
        await this.store.finishProviderEvent(
          recorded.id,
          "processed",
          "Payment was already verified as successful.",
        );
        return {
          received: true,
          duplicate: false,
          ignored: true,
          paymentStatus: "successful",
        };
      }

      await this.store.markPaymentVerified({
        paymentId: payment.id,
        status: verified.status,
        providerPaymentId: verified.providerPaymentId,
        providerStatus: verified.providerStatus,
        paymentMethod: verified.paymentMethod ?? null,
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

  private async publicStatus(payment: StoredPayment): Promise<PublicPaymentStatus> {
    const link = payment.paymentLinkId
      ? await this.store.getPaymentLink(payment.ownerId, payment.paymentLinkId)
      : null;

    return {
      reference: payment.reference,
      status: payment.status,
      paymentLinkCode: link?.code ?? null,
      paymentLinkTitle: link?.title ?? null,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      baseAmountMinor: payment.baseAmountMinor,
      baseCurrency: payment.baseCurrency,
      paymentMethod: payment.paymentMethod,
      createdAt: payment.createdAt,
      verifiedAt: payment.verifiedAt,
    };
  }

  async getPublicPaymentStatus(reference: string): Promise<PublicPaymentStatus> {
    const payment = await this.store.getPaymentByReference(reference);
    if (!payment || payment.provider !== this.provider.name) {
      throw ApiError.notFound("No SHONAX payment matches this reference.");
    }
    return this.publicStatus(payment);
  }

  /**
   * Server-side verification for the result page. A browser can request this,
   * but only the provider response can change the payment status.
   */
  async verifyPublicPayment(reference: string): Promise<PublicPaymentStatus> {
    const payment = await this.store.getPaymentByReference(reference);
    if (!payment || payment.provider !== this.provider.name) {
      throw ApiError.notFound("No SHONAX payment matches this reference.");
    }

    if (
      payment.status === "successful" ||
      payment.status === "refunded" ||
      payment.status === "partially_refunded" ||
      payment.status === "failed" ||
      payment.status === "cancelled"
    ) {
      return this.publicStatus(payment);
    }

    if (!payment.providerPaymentId) {
      return this.publicStatus(payment);
    }

    const verified = await this.provider.verifyPayment(payment.providerPaymentId);
    const referenceMismatch =
      Boolean(verified.providerReference) &&
      verified.providerReference !== payment.reference;

    if (
      verified.amountMinor !== payment.amountMinor ||
      verified.currency.toUpperCase() !== payment.currency.toUpperCase() ||
      referenceMismatch
    ) {
      await this.store.markPaymentVerified({
        paymentId: payment.id,
        status: "failed",
        providerPaymentId: verified.providerPaymentId,
        providerStatus: "amount_currency_or_reference_mismatch",
        paymentMethod: verified.paymentMethod ?? null,
      });
      await this.store.audit({
        actorId: null,
        actorRole: "system",
        action: "payment.verification.mismatch",
        resourceType: "payment",
        resourceId: payment.id,
        metadata: {
          expectedAmountMinor: payment.amountMinor,
          verifiedAmountMinor: verified.amountMinor,
          expectedCurrency: payment.currency,
          verifiedCurrency: verified.currency,
        },
        ipAddress: null,
        userAgent: null,
      });
      throw new ApiError(
        409,
        "payment_provider_error",
        "The provider response did not match the expected amount or currency.",
      );
    }

    await this.store.markPaymentVerified({
      paymentId: payment.id,
      status: verified.status,
      providerPaymentId: verified.providerPaymentId,
      providerStatus: verified.providerStatus,
      paymentMethod: verified.paymentMethod ?? null,
    });

    if (verified.status === "successful") {
      await this.accrueCommission(payment);
    }

    const updated = await this.store.getPaymentByReference(payment.reference);
    return this.publicStatus(updated ?? payment);
  }

  private async accrueCommission(payment: StoredPayment): Promise<void> {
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
      paymentMethod: verified.paymentMethod ?? null,
    });
    return verified.status;
  }
}
