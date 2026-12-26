import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentStatus } from "../../contracts/index.js";
import type { AppConfig } from "../config.js";
import { ApiError } from "../errors.js";
import type { Logger } from "../logger.js";
import type {
  InitializedPayment,
  InitializePaymentInput,
  PaymentProvider,
  ProviderRefundResult,
  RefundRequest,
  VerifiedProviderPayment,
  VerifiedWebhookEvent,
} from "./provider.js";

const STRIPE_API = "https://api.stripe.com/v1";
const WEBHOOK_TOLERANCE_SECONDS = 300;

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | null {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0] ?? null;
  return raw ?? null;
}

function parseSignature(header: string): { timestamp: string; signatures: string[] } | null {
  const parts = header.split(",").map((part) => part.trim());
  const timestamp = parts.find((part) => part.startsWith("t="))?.slice(2);
  const signatures = parts
    .filter((part) => part.startsWith("v1="))
    .map((part) => part.slice(3));

  if (!timestamp || signatures.length === 0) return null;
  return { timestamp, signatures };
}

/**
 * Verify a Stripe webhook HMAC signature against the raw request body.
 * The raw body must be captured before JSON parsing.
 */
export function verifyStripeSignature(
  rawBody: Buffer,
  signatureHeader: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const parsed = parseSignature(signatureHeader);
  if (!parsed) return false;

  const timestamp = Number(parsed.timestamp);
  if (!Number.isFinite(timestamp)) return false;
  if (Math.abs(nowSeconds - timestamp) > WEBHOOK_TOLERANCE_SECONDS) return false;

  const expected = createHmac("sha256", secret)
    .update(`${parsed.timestamp}.`)
    .update(rawBody)
    .digest("hex");

  const expectedBuffer = Buffer.from(expected, "utf8");

  return parsed.signatures.some((signature) => {
    const candidate = Buffer.from(signature, "utf8");
    return (
      candidate.length === expectedBuffer.length &&
      timingSafeEqual(candidate, expectedBuffer)
    );
  });
}

function mapStripeStatus(status: string): PaymentStatus {
  switch (status) {
    case "succeeded":
    case "paid":
      return "successful";
    case "processing":
      return "processing";
    case "requires_action":
      return "requires_action";
    case "canceled":
      return "cancelled";
    case "requires_payment_method":
      return "failed";
    default:
      return "pending";
  }
}

type StripeObject = Record<string, unknown>;

export class StripePaymentProvider implements PaymentProvider {
  readonly name = "stripe";
  readonly configured: boolean;
  private readonly secretKey: string | null;
  private readonly webhookSecret: string | null;

  constructor(
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {
    this.secretKey = config.payments.stripeSecretKey;
    this.webhookSecret = config.payments.stripeWebhookSecret;
    this.configured = Boolean(this.secretKey && this.webhookSecret);
  }

  private requireSecret(): string {
    if (!this.secretKey) {
      throw ApiError.providerUnconfigured(
        "Payments are temporarily unavailable. Please try again later.",
      );
    }
    return this.secretKey;
  }

  private async request(
    path: string,
    init: RequestInit & { idempotencyKey?: string } = {},
  ): Promise<StripeObject> {
    const secret = this.requireSecret();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${secret}`);
    if (init.idempotencyKey) {
      headers.set("Idempotency-Key", init.idempotencyKey);
    }

    let response: Response;
    try {
      response = await fetch(`${STRIPE_API}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      this.logger.error({ err: error }, "Stripe request failed");
      throw new ApiError(
        502,
        "payment_provider_error",
        "The payment provider could not be reached. No payment was confirmed.",
      );
    }

    const body = (await response.json().catch(() => ({}))) as StripeObject;

    if (!response.ok) {
      const providerMessage =
        typeof body.error === "object" && body.error
          ? String((body.error as StripeObject).message ?? "Provider error")
          : "Provider error";
      this.logger.error(
        { status: response.status, providerMessage },
        "Stripe API returned an error",
      );
      throw new ApiError(
        502,
        "payment_provider_error",
        "The payment provider rejected the request. No payment was confirmed.",
      );
    }

    return body;
  }

  async initializePayment(input: InitializePaymentInput): Promise<InitializedPayment> {
    if (!this.config.payments.successUrl || !this.config.payments.cancelUrl) {
      throw ApiError.providerUnconfigured(
        "Payments are temporarily unavailable. Please try again later.",
      );
    }

    const form = new URLSearchParams();
    form.set("mode", "payment");
    form.set("success_url", this.config.payments.successUrl);
    form.set("cancel_url", this.config.payments.cancelUrl);
    form.set("client_reference_id", input.reference);
    form.set("metadata[reference]", input.reference);
    form.set("payment_intent_data[metadata][reference]", input.reference);
    form.set("line_items[0][quantity]", "1");
    form.set("line_items[0][price_data][currency]", input.currency.toLowerCase());
    form.set("line_items[0][price_data][unit_amount]", String(input.amountMinor));
    form.set("line_items[0][price_data][product_data][name]", input.description.slice(0, 250));
    if (input.customerEmail) {
      form.set("customer_email", input.customerEmail);
    }

    const session = await this.request("/checkout/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      idempotencyKey: `shonax-init-${input.reference}`,
    });

    const id = String(session.id ?? "");
    const url = String(session.url ?? "");

    if (!id || !url) {
      throw new ApiError(
        502,
        "payment_provider_error",
        "The payment provider did not return a checkout session.",
      );
    }

    return { providerPaymentId: id, checkoutUrl: url };
  }

  async verifyPayment(providerPaymentId: string): Promise<VerifiedProviderPayment> {
    if (providerPaymentId.startsWith("cs_")) {
      const session = await this.request(
        `/checkout/sessions/${encodeURIComponent(providerPaymentId)}`,
      );
      const paid = String(session.payment_status ?? "") === "paid";
      const status = paid
        ? "successful"
        : mapStripeStatus(String(session.status ?? "open"));
      const intent =
        typeof session.payment_intent === "string" ? session.payment_intent : null;

      const metadata =
        session.metadata && typeof session.metadata === "object"
          ? (session.metadata as StripeObject)
          : null;
      return {
        providerPaymentId: intent ?? providerPaymentId,
        status,
        providerStatus: String(session.payment_status ?? session.status ?? "unknown"),
        amountMinor: Number(session.amount_total ?? 0),
        currency: String(session.currency ?? "").toUpperCase(),
        paymentMethod: null,
        // Our SHONAX reference was stored as client_reference_id/metadata
        // at initialization; returning the session id here would always
        // mismatch the stored payment reference.
        providerReference:
          (typeof session.client_reference_id === "string"
            ? session.client_reference_id
            : null) ??
          (metadata && typeof metadata.reference === "string"
            ? metadata.reference
            : null),
      };
    }

    const intent = await this.request(
      `/payment_intents/${encodeURIComponent(providerPaymentId)}`,
    );
    const intentMetadata =
      intent.metadata && typeof intent.metadata === "object"
        ? (intent.metadata as StripeObject)
        : null;
    return {
      providerPaymentId,
      status: mapStripeStatus(String(intent.status ?? "unknown")),
      providerStatus: String(intent.status ?? "unknown"),
      amountMinor: Number(intent.amount_received ?? intent.amount ?? 0),
      currency: String(intent.currency ?? "").toUpperCase(),
      paymentMethod: null,
      providerReference:
        intentMetadata && typeof intentMetadata.reference === "string"
          ? intentMetadata.reference
          : null,
    };
  }

  async verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<VerifiedWebhookEvent> {
    if (!this.webhookSecret) {
      throw ApiError.providerUnconfigured(
        "Payment notifications are not available right now.",
      );
    }

    const signature = headerValue(headers, "stripe-signature");
    if (!signature || !verifyStripeSignature(rawBody, signature, this.webhookSecret)) {
      throw new ApiError(
        401,
        "invalid_webhook_signature",
        "The webhook signature is invalid.",
      );
    }

    let event: StripeObject;
    try {
      event = JSON.parse(rawBody.toString("utf8")) as StripeObject;
    } catch {
      throw ApiError.badRequest("The webhook payload is not valid JSON.");
    }

    const eventId = String(event.id ?? "");
    const eventType = String(event.type ?? "");
    if (!eventId || !eventType) {
      throw ApiError.badRequest("The webhook payload is missing an event id or type.");
    }

    const data = (event.data ?? {}) as StripeObject;
    const object = (data.object ?? {}) as StripeObject;
    const metadata = (object.metadata ?? {}) as StripeObject;

    const paymentReference =
      typeof metadata.reference === "string" ? metadata.reference : null;
    const intent =
      typeof object.payment_intent === "string" ? object.payment_intent : null;
    const providerPaymentId = intent ?? (typeof object.id === "string" ? object.id : null);

    const eventKind: VerifiedWebhookEvent["eventKind"] = eventType.startsWith(
      "charge.refund.",
    )
      ? "refund"
      : eventType.startsWith("charge.dispute.")
        ? "dispute"
        : eventType.startsWith("payment_intent.") || eventType.startsWith("charge.")
          ? "charge"
          : "other";

    const refundReference =
      typeof metadata.reference === "string" ? metadata.reference : null;
    const amountMinorRaw = Number(object.amount ?? object.amount_refunded);
    const amountMinor =
      Number.isFinite(amountMinorRaw) && amountMinorRaw > 0
        ? Math.round(amountMinorRaw)
        : null;
    const currency =
      typeof object.currency === "string" && object.currency
        ? object.currency.toUpperCase()
        : null;

    return {
      providerEventId: eventId,
      eventType,
      paymentReference,
      providerPaymentId,
      payload: event,
      eventKind,
      refundReference: eventKind === "refund" ? refundReference : null,
      refundId: eventKind === "refund" && typeof object.id === "string" ? object.id : null,
      disputeId: eventKind === "dispute" && typeof object.id === "string" ? object.id : null,
      amountMinor: eventKind === "refund" || eventKind === "dispute" ? amountMinor : null,
      currency: eventKind === "refund" || eventKind === "dispute" ? currency : null,
      providerStatus:
        typeof object.status === "string" ? object.status : null,
    };
  }

  async refund(request: RefundRequest): Promise<ProviderRefundResult> {
    const form = new URLSearchParams();
    form.set("payment_intent", request.providerPaymentId);
    form.set("amount", String(request.amountMinor));
    if (request.reason) form.set("reason", request.reason);
    if (request.reference) form.set("metadata[reference]", request.reference);

    const refund = await this.request("/refunds", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      idempotencyKey: `shonax-refund-${request.providerPaymentId}-${request.amountMinor}`,
    });

    const providerStatus = String(refund.status ?? "pending");
    const metadata = (refund.metadata ?? {}) as StripeObject;

    return {
      providerRefundId: String(refund.id ?? ""),
      // Stripe uses "canceled"; the SHONAX schema uses "cancelled".
      status: providerStatus === "canceled" ? "cancelled" : providerStatus,
      reference:
        typeof metadata.reference === "string"
          ? metadata.reference
          : request.reference ?? null,
    };
  }

  async getRefundStatus(providerRefundId: string) {
    const refund = await this.request(
      `/refunds/${encodeURIComponent(providerRefundId)}`,
    );
    const providerStatus = String(refund.status ?? "pending");
    return {
      providerRefundId: String(refund.id ?? providerRefundId),
      status: providerStatus === "canceled" ? "cancelled" : providerStatus,
    };
  }
}
