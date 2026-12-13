import { createHash, createHmac, timingSafeEqual } from "node:crypto";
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

const PAYSTACK_API = "https://api.paystack.co";
const SIGNATURE_TOLERANCE_SECONDS = 300;

type PaystackObject = Record<string, unknown>;

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | null {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0] ?? null;
  return raw ?? null;
}

function safeEqualHex(expected: Buffer, hex: string): boolean {
  if (!/^[0-9a-f]{128}$/i.test(hex)) return false;
  const candidate = Buffer.from(hex, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

type ParsedPaystackSignature = {
  timestamp: number;
  signatures: string[];
};

function parsePaystackSignature(header: string): ParsedPaystackSignature | null {
  let timestamp: number | null = null;
  const signatures: string[] = [];

  for (const part of header.split(",")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();

    if (key === "t" && /^\d+$/.test(value)) {
      timestamp = Number(value);
    } else if (key === "v1") {
      // Format is `v1=<key-id>:<hex>`; the key id only selects which secret
      // the sender used during rotation. Accept a bare hex value too.
      const colon = value.indexOf(":");
      signatures.push(colon !== -1 ? value.slice(colon + 1) : value);
    }
  }

  if (timestamp === null || signatures.length === 0) return null;
  return { timestamp, signatures };
}

/**
 * Verify the newer `Paystack-Signature` header.
 *
 * HMAC-SHA512 over `${t}.${rawBody}` keyed by the full whsec_ signing secret.
 */
export function verifyPaystackSignatureHeader(
  rawBody: Buffer,
  header: string,
  signingSecret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const parsed = parsePaystackSignature(header);
  if (!parsed) return false;
  if (Math.abs(nowSeconds - parsed.timestamp) > SIGNATURE_TOLERANCE_SECONDS) {
    return false;
  }

  const expected = createHmac("sha512", signingSecret)
    .update(`${parsed.timestamp}.`)
    .update(rawBody)
    .digest();

  return parsed.signatures.some((signature) => safeEqualHex(expected, signature));
}

/**
 * Verify the deprecated `x-paystack-signature` header.
 *
 * HMAC-SHA512 over the exact raw body, keyed by the Paystack secret key.
 */
export function verifyLegacyPaystackSignature(
  rawBody: Buffer,
  signature: string,
  secretKey: string,
): boolean {
  const expected = createHmac("sha512", secretKey).update(rawBody).digest();
  return safeEqualHex(expected, signature.trim());
}

/**
 * Verify whichever Paystack signature header is present.
 *
 * When `Paystack-Signature` is present it must validate; falling back to the
 * legacy header in that situation would weaken the newer rotation scheme.
 */
export function verifyPaystackWebhookSignature(
  rawBody: Buffer,
  headers: Record<string, string | string[] | undefined>,
  input: {
    secretKey: string | null;
    signingSecret: string | null;
    nowSeconds?: number;
  },
): boolean {
  const modern = headerValue(headers, "paystack-signature");
  if (modern !== null && modern.trim() !== "") {
    if (!input.signingSecret) return false;
    return verifyPaystackSignatureHeader(
      rawBody,
      modern,
      input.signingSecret,
      input.nowSeconds,
    );
  }

  const legacy = headerValue(headers, "x-paystack-signature");
  if (!legacy || !input.secretKey) return false;
  return verifyLegacyPaystackSignature(rawBody, legacy, input.secretKey);
}

/** Map Paystack refund statuses onto the SHONAX refunds schema values. */
export function mapPaystackRefundStatus(status: string): string {
  switch (status.toLowerCase()) {
    case "success":
    case "succeeded":
      return "succeeded";
    case "failed":
    case "error":
      return "failed";
    case "cancelled":
    case "canceled":
      return "cancelled";
    default:
      return "pending";
  }
}

export function mapPaystackStatus(status: string): PaymentStatus {
  switch (status.toLowerCase()) {
    case "success":
      return "successful";
    case "failed":
      return "failed";
    case "abandoned":
      return "cancelled";
    case "reversed":
      return "refunded";
    case "ongoing":
    case "processing":
    case "queued":
      return "processing";
    case "pending":
    default:
      return "pending";
  }
}

function parseMetadata(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export class PaystackPaymentProvider implements PaymentProvider {
  readonly name = "paystack";
  readonly configured: boolean;
  private readonly secretKey: string | null;
  private readonly webhookSecret: string | null;

  constructor(
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {
    this.secretKey = config.payments.paystack.secretKey;
    this.webhookSecret = config.payments.paystack.webhookSecret;
    this.configured = Boolean(this.secretKey);
    if (this.configured && !this.webhookSecret) {
      // Diagnostic only (no secret values logged): without the whsec_
      // signing secret, modern Paystack-Signature webhooks can never
      // verify and every delivery is rejected with 401. Legacy
      // x-paystack-signature verification with the secret key still works.
      this.logger.warn(
        {},
        "Paystack webhook signing secret (PAYSTACK_WEBHOOK_SECRET) is not configured; modern webhooks will be rejected",
      );
    }
  }

  private requireSecret(): string {
    if (!this.secretKey) {
      this.logger.error({}, "Paystack secret key is not configured");
      throw ApiError.providerUnconfigured(
        "Payments are temporarily unavailable. Please try again later.",
      );
    }
    return this.secretKey;
  }

  private async request(
    path: string,
    init: RequestInit = {},
  ): Promise<PaystackObject> {
    const secret = this.requireSecret();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${secret}`);
    headers.set("Accept", "application/json");
    if (init.body !== undefined) headers.set("Content-Type", "application/json");

    let response: Response;
    try {
      response = await fetch(`${PAYSTACK_API}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      this.logger.error({ err: error }, "Paystack request failed");
      throw new ApiError(
        502,
        "payment_provider_error",
        "The payment provider could not be reached. No payment was confirmed.",
      );
    }

    const body = (await response.json().catch(() => ({}))) as PaystackObject;

    if (!response.ok || body.status === false) {
      const providerMessage =
        typeof body.message === "string" ? body.message : "Provider error";
      this.logger.error(
        { status: response.status, providerMessage },
        "Paystack API returned an error",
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
    if (!input.customerEmail) {
      throw ApiError.badRequest(
        "An email address is required to complete this payment.",
      );
    }

    const callbackUrl = new URL(input.successUrl);
    callbackUrl.searchParams.set("reference", input.reference);

    const currency = input.currency.toUpperCase();

    const body = await this.request("/transaction/initialize", {
      method: "POST",
      body: JSON.stringify({
        email: input.customerEmail,
        amount: input.amountMinor,
        currency,
        // Explicitly request the supported channels. Omitting `channels`
        // uses Paystack's default set, which does not include
        // bank_transfer even when it is enabled on the account, so the
        // hosted checkout showed only Card and USSD. `bank_transfer`
        // (temporary virtual account) is distinct from `bank`
        // (pay-with-bank) and is only available for NGN transactions.
        channels:
          currency === "NGN"
            ? ["card", "ussd", "bank_transfer"]
            : ["card", "ussd"],
        reference: input.reference,
        callback_url: callbackUrl.toString(),
        metadata: {
          reference: input.reference,
          description: input.description.slice(0, 500),
        },
        // Split: the merchant subaccount receives its share and the main
        // account bears Paystack fees. percentage_charge is configured on
        // the subaccount at creation time and is NOT sent here.
        ...(input.subaccountCode && {
          subaccount: input.subaccountCode,
          bearer: "account",
        }),
      }),
    });

    const data = parseMetadata(body.data);
    const authorizationUrl = typeof data.authorization_url === "string"
      ? data.authorization_url
      : "";
    const reference = typeof data.reference === "string" ? data.reference : input.reference;

    if (!authorizationUrl) {
      throw new ApiError(
        502,
        "payment_provider_error",
        "We couldn't start your payment. Please try again.",
      );
    }

    return {
      providerPaymentId: reference,
      checkoutUrl: authorizationUrl,
    };
  }

  async verifyPayment(providerPaymentId: string): Promise<VerifiedProviderPayment> {
    const body = await this.request(
      `/transaction/verify/${encodeURIComponent(providerPaymentId)}`,
    );
    const data = parseMetadata(body.data);
    const reference =
      typeof data.reference === "string" ? data.reference : providerPaymentId;
    const status = mapPaystackStatus(String(data.status ?? "unknown"));
    const channel = typeof data.channel === "string" ? data.channel : null;

    return {
      providerPaymentId: reference,
      status,
      providerStatus: String(data.status ?? "unknown"),
      amountMinor: Number(data.amount ?? 0),
      currency: String(data.currency ?? "").toUpperCase(),
      paymentMethod: channel,
      providerReference: reference,
    };
  }

  async verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<VerifiedWebhookEvent> {
    if (!this.webhookSecret && !this.secretKey) {
      throw ApiError.providerUnconfigured(
        "Payment notifications are not available right now.",
      );
    }

    const valid = verifyPaystackWebhookSignature(rawBody, headers, {
      secretKey: this.secretKey,
      signingSecret: this.webhookSecret,
    });

    if (!valid) {
      throw new ApiError(
        401,
        "invalid_webhook_signature",
        "The webhook signature is invalid.",
      );
    }

    let event: PaystackObject;
    try {
      event = JSON.parse(rawBody.toString("utf8")) as PaystackObject;
    } catch {
      throw ApiError.badRequest("The webhook payload is not valid JSON.");
    }

    const eventType = typeof event.event === "string" ? event.event : "";
    const data = parseMetadata(event.data);
    const reference = typeof data.reference === "string" ? data.reference : null;
    const transactionId =
      typeof data.id === "number" || typeof data.id === "string" ? String(data.id) : null;
    const providerStatus = typeof data.status === "string" ? data.status : "";

    if (!eventType) {
      throw ApiError.badRequest("The webhook payload is missing an event type.");
    }

    // Paystack retries the same event. Its payload has no separate event id for
    // every delivery, so use a deterministic composite of stable fields.
    const providerEventId = transactionId
      ? `${eventType}:${transactionId}:${providerStatus}`
      : `${eventType}:${createHash("sha256").update(rawBody).digest("hex").slice(0, 32)}`;

    return {
      providerEventId,
      eventType,
      paymentReference: reference,
      providerPaymentId: reference ?? transactionId,
      payload: event,
    };
  }

  async refund(request: RefundRequest): Promise<ProviderRefundResult> {
    const body = await this.request("/refund", {
      method: "POST",
      body: JSON.stringify({
        transaction: request.providerPaymentId,
        amount: request.amountMinor,
        ...(request.reason ? { merchant_note: request.reason.slice(0, 200) } : {}),
      }),
    });

    const data = parseMetadata(body.data);
    return {
      providerRefundId: String(data.id ?? ""),
      status: mapPaystackRefundStatus(String(data.status ?? "pending")),
    };
  }

  async getRefundStatus(providerRefundId: string): Promise<ProviderRefundResult> {
    const body = await this.request(
      `/refund/${encodeURIComponent(providerRefundId)}`,
    );

    const data = parseMetadata(body.data);
    return {
      providerRefundId: String(data.id ?? providerRefundId),
      status: mapPaystackRefundStatus(String(data.status ?? "pending")),
    };
  }

  /**
   * Paystack identifies settlement banks by numeric code, while SHONAX stores
   * the human-readable bank name from the payout form. Resolve name -> code
   * via the bank list; a value that is already a 3-digit code passes through.
   */
  private async resolveBankCode(bankName: string): Promise<string | null> {
    const cleaned = bankName.trim();
    if (/^\d{3}$/.test(cleaned)) return cleaned;

    const body = await this.request("/bank?currency=NGN");
    const banks = Array.isArray(body.data) ? (body.data as PaystackObject[]) : [];
    const normalize = (value: string) =>
      value.toLowerCase().replace(/[^a-z0-9]/g, "");
    const target = normalize(cleaned);
    const match = banks.find(
      (bank) =>
        typeof bank.name === "string" && normalize(bank.name) === target,
    );

    return match && typeof match.code === "string" ? match.code : null;
  }

  async createPaystackSubaccount(
    ownerId: string,
    bankName: string,
    accountName: string,
    accountNumber: string,
    percentageCharge?: number,
  ): Promise<{ success: boolean; subaccountCode?: string; error?: string }> {
    try {
      const bankCode = await this.resolveBankCode(bankName);
      if (!bankCode) {
        return {
          success: false,
          error: `Bank "${bankName}" is not supported for settlement accounts yet.`,
        };
      }

      const body = await this.request("/subaccount", {
        method: "POST",
        body: JSON.stringify({
          business_name: accountName,
          settlement_bank: bankCode,
          account_number: accountNumber,
          currency: "NGN",
          // The platform share (SHONAX model: 1%) is configured here, on
          // the subaccount, from the same commission rate that drives the
          // ledger. Transaction initialization must never carry it.
          percentage_charge:
            typeof percentageCharge === "number" &&
            Number.isFinite(percentageCharge) &&
            percentageCharge >= 0 &&
            percentageCharge <= 100
              ? percentageCharge
              : 1,
        }),
      });

      if (body.status === true && body.data) {
        const data = body.data as PaystackObject;
        // Paystack returns the ACCT_... code in `subaccount_code`; `id` is
        // the internal numeric id and is not a valid split identifier.
        const subaccountCode =
          typeof data.subaccount_code === "string"
            ? data.subaccount_code
            : typeof data.id === "number" || typeof data.id === "string"
              ? String(data.id)
              : "";

        if (!subaccountCode) {
          return { success: false, error: "Paystack did not return a subaccount code." };
        }

        return { success: true, subaccountCode };
      }

      return {
        success: false,
        error: typeof body.message === "string" ? body.message : "Subaccount creation failed.",
      };
    } catch (error: any) {
      this.logger.error({ err: error }, "Paystack subaccount creation failed");
      return {
        success: false,
        error: error.message || "Subaccount creation failed.",
      };
    }
  }

  async resolveBankAccount(
    _ownerId: string,
    bankName: string,
    accountNumber: string,
  ): Promise<{ success: boolean; verifiedAccountName?: string; error?: string }> {
    try {
      const bankCode = await this.resolveBankCode(bankName);
      if (!bankCode) {
        return {
          success: false,
          error: `Bank "${bankName}" is not supported for settlement accounts yet.`,
        };
      }

      const query = new URLSearchParams({
        account_number: accountNumber,
        bank_code: bankCode,
      });
      const body = await this.request(`/bank/resolve?${query.toString()}`);

      if (body.status === true && body.data) {
        const data = body.data as { account_name?: string; [key: string]: unknown };
        return {
          success: true,
          verifiedAccountName: typeof data.account_name === "string"
            ? data.account_name
            : undefined,
        };
      }

      return {
        success: false,
        error: typeof body.message === "string" ? body.message : "Bank account resolution failed.",
      };
    } catch (error: any) {
      this.logger.error({ err: error }, "Paystack bank account resolution failed");
      return {
        success: false,
        error: error.message || "Bank account resolution failed.",
      };
    }
  }
}
