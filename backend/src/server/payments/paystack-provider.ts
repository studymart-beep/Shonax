import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentStatus } from "../../contracts/index.js";
import type { AppConfig } from "../config.js";
import { ApiError } from "../errors.js";
import type { Logger } from "../logger.js";
import type {
  InitializedPayment,
  InitializePaymentInput,
  ListSettlementsInput,
  PaymentProvider,
  ProviderRefundResult,
  ProviderSettlementList,
  ProviderSettlementTransactionList,
  RefundRequest,
  VerifiedProviderPayment,
  VerifiedWebhookEvent,
} from "./provider.js";
import { normalizeRefundStatus } from "./refund-status.js";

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

/**
 * Map Paystack refund statuses onto the SHONAX refunds schema values.
 *
 * Paystack's documented refund lifecycle is pending -> processing ->
 * needs-attention | failed | processed. `processed` means the refund
 * succeeded and the transaction becomes `reversed`; treating it as pending
 * (the old default) left refunded payments marked successful forever.
 */
export function mapPaystackRefundStatus(status: string): string {
  return normalizeRefundStatus(status);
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
    if (currency !== "NGN") {
      throw new ApiError(
        400,
        "currency_unsupported",
        "SHONAX processes payments in Nigerian Naira (₦) only.",
        { requestedCurrency: currency, supportedCurrencies: ["NGN"] },
      );
    }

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
        // account receives the platform percentage configured on the
        // subaccount at creation time. `bearer` only chooses between the main
        // account and the subaccount -- there is no "customer" bearer. When
        // the Paystack account is configured (dashboard) to pass transaction
        // fees to customers, Paystack adds its fee on top of this amount at
        // checkout, so SHONAX must NOT add another fee here.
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

    const fee = Number(data.fees);
    const charged = Number(data.amount ?? 0);
    // Paystack returns `requested_amount` separately from the fee-inclusive
    // `amount` when fees are passed to the customer. It is the amount SHONAX
    // initialized and therefore the one that must be matched to our record.
    const requested = Number(data.requested_amount);

    return {
      providerPaymentId: reference,
      status,
      providerStatus: String(data.status ?? "unknown"),
      amountMinor: charged,
      currency: String(data.currency ?? "").toUpperCase(),
      paymentMethod: channel,
      providerReference: reference,
      requestedAmountMinor:
        Number.isFinite(requested) && requested > 0
          ? Math.round(requested)
          : null,
      chargedAmountMinor:
        Number.isFinite(charged) && charged >= 0 ? Math.round(charged) : null,
      feeMinor: Number.isFinite(fee) && fee >= 0 ? Math.round(fee) : null,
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

    if (!eventType) {
      throw ApiError.badRequest("The webhook payload is missing an event type.");
    }

    const data = parseMetadata(event.data);
    const transaction = parseMetadata(data.transaction);
    const providerStatus = typeof data.status === "string" ? data.status : "";

    const eventKind: VerifiedWebhookEvent["eventKind"] = eventType.startsWith(
      "charge.dispute.",
    )
      ? "dispute"
      : eventType.startsWith("refund.")
        ? "refund"
        : eventType === "charge.success" || eventType.startsWith("charge.")
          ? "charge"
          : "other";

    const reference =
      typeof data.reference === "string"
        ? data.reference
        : typeof data.transaction_reference === "string"
          ? data.transaction_reference
          : typeof transaction.reference === "string"
            ? transaction.reference
            : null;

    const transactionId =
      typeof data.id === "number" || typeof data.id === "string"
        ? String(data.id)
        : typeof transaction.id === "number" || typeof transaction.id === "string"
          ? String(transaction.id)
          : null;

    const refundId =
      typeof data.id === "number" || typeof data.id === "string"
        ? String(data.id)
        : null;
    const refundReference =
      typeof data.refund_reference === "string" ? data.refund_reference : null;
    const disputeId =
      eventKind === "dispute" && refundId ? refundId : null;
    const amount = Number(data.amount ?? data.refund_amount ?? transaction.amount);
    const currencyRaw = data.currency ?? transaction.currency;

    // Paystack retries the same event and its payload has no separate event id
    // for every delivery, so use a deterministic composite of stable fields.
    // Refund and dispute events must include their own identifiers: several
    // distinct events can share one transaction and status.
    const eventIdentity =
      eventKind === "refund"
        ? refundReference ??
          refundId ??
          `${reference ?? "unknown"}:${amount}:${providerStatus}`
        : eventKind === "dispute"
          ? `${disputeId ?? transactionId}:${providerStatus}:${
              typeof data.resolution === "string" ? data.resolution : ""
            }`
          : transactionId
            ? `${transactionId}:${providerStatus}`
            : null;

    const providerEventId = eventIdentity
      ? `${eventType}:${eventIdentity}`
      : `${eventType}:${createHash("sha256").update(rawBody).digest("hex").slice(0, 32)}`;

    return {
      providerEventId,
      eventType,
      paymentReference: reference,
      providerPaymentId: reference ?? transactionId,
      payload: event,
      eventKind,
      refundReference,
      refundId: eventKind === "refund" ? refundId : null,
      disputeId,
      amountMinor: Number.isFinite(amount) && amount > 0 ? Math.round(amount) : null,
      currency:
        typeof currencyRaw === "string" && currencyRaw
          ? currencyRaw.toUpperCase()
          : null,
      providerStatus: providerStatus || null,
      resolution:
        typeof data.resolution === "string" ? data.resolution : null,
    };
  }

  async refund(request: RefundRequest): Promise<ProviderRefundResult> {
    const body = await this.request("/refund", {
      method: "POST",
      body: JSON.stringify({
        transaction: request.providerPaymentId,
        amount: request.amountMinor,
        // Deterministic reference: Paystack rejects a retry of the same
        // reference instead of creating a second refund, and refund webhooks
        // carry it back so the local record can be matched exactly.
        ...(request.reference ? { reference: request.reference } : {}),
        ...(request.reason ? { merchant_note: request.reason.slice(0, 200) } : {}),
      }),
    });

    const data = parseMetadata(body.data);
    return {
      providerRefundId: String(data.id ?? ""),
      status: mapPaystackRefundStatus(String(data.status ?? "pending")),
      reference:
        typeof data.reference === "string"
          ? data.reference
          : request.reference ?? null,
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
      reference:
        typeof data.reference === "string" ? data.reference : null,
    };
  }

  /**
   * Paystack identifies settlement banks by numeric code, while SHONAX stores
   * the human-readable bank name from the payout form. Resolve name -> code
   * via the bank list; a value that is already a 3-digit code passes through.
   */
  private async fetchBanks(currency = "NGN"): Promise<PaystackObject[]> {
    const body = await this.request(
      `/bank?currency=${encodeURIComponent(currency)}`,
    );
    return Array.isArray(body.data) ? (body.data as PaystackObject[]) : [];
  }

  /** Settlement banks for the merchant bank picker. */
  async listBanks(currency: string): Promise<{
    success: boolean;
    banks?: Array<{ code: string; name: string }>;
    error?: string;
  }> {
    try {
      const banks = await this.fetchBanks(currency);
      const mapped = banks
        .filter(
          (bank) =>
            typeof bank.code === "string" && typeof bank.name === "string",
        )
        .map((bank) => ({
          code: String(bank.code),
          name: String(bank.name),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));

      return { success: true, banks: mapped };
    } catch (error: any) {
      this.logger.error({ err: error }, "Paystack bank list failed");
      return {
        success: false,
        error: error.message || "The bank list is temporarily unavailable.",
      };
    }
  }

  private async resolveBankCode(bankName: string): Promise<string | null> {
    const cleaned = bankName.trim();
    if (/^\d{3}$/.test(cleaned)) return cleaned;

    const banks = await this.fetchBanks("NGN");
    const normalize = (value: string) =>
      value.toLowerCase().replace(/[^a-z0-9]/g, "");
    const target = normalize(cleaned);
    const match = banks.find(
      (bank) =>
        typeof bank.name === "string" && normalize(bank.name) === target,
    );

    return match && typeof match.code === "string" ? match.code : null;
  }

  /**
   * Look for an existing subaccount for this bank/account pair.
   *
   * Retry safety: if a previous attempt created the subaccount but its
   * response was lost (or the local save failed), a retry must adopt that
   * subaccount instead of creating a second one for the same bank account.
   */
  async findPaystackSubaccount(input: {
    bankName: string;
    accountNumber: string;
  }): Promise<{ success: boolean; subaccountCode?: string; error?: string }> {
    try {
      const bankCode = await this.resolveBankCode(input.bankName);
      if (!bankCode) {
        return {
          success: false,
          error: `Bank "${input.bankName}" is not supported for settlement accounts yet.`,
        };
      }

      const normalize = (value: string) =>
        value.toLowerCase().replace(/[^a-z0-9]/g, "");
      const targetBank = normalize(input.bankName);
      const targetAccount = input.accountNumber.replace(/\s+/g, "");

      // Paystack paginates the subaccount list. Bound the walk so a provider
      // problem can never turn onboarding into an unbounded request loop.
      for (let page = 1; page <= 10; page += 1) {
        const body = await this.request(
          `/subaccount?perPage=100&page=${page}`,
        );
        const rows = Array.isArray(body.data)
          ? (body.data as PaystackObject[])
          : [];

        for (const row of rows) {
          const accountNumber =
            typeof row.account_number === "string"
              ? row.account_number.replace(/\s+/g, "")
              : "";
          if (accountNumber !== targetAccount) continue;

          const settlementBank =
            typeof row.settlement_bank === "string"
              ? row.settlement_bank
              : "";
          const bankMatches =
            !settlementBank ||
            normalize(settlementBank) === targetBank ||
            settlementBank === bankCode;
          if (!bankMatches) continue;

          const code =
            typeof row.subaccount_code === "string"
              ? row.subaccount_code.trim()
              : "";
          if (/^ACCT_[A-Za-z0-9_]+$/.test(code)) {
            return { success: true, subaccountCode: code };
          }
        }

        if (rows.length < 100) break;
      }

      return { success: true };
    } catch (error: any) {
      this.logger.error({ err: error }, "Paystack subaccount lookup failed");
      return {
        success: false,
        error: error.message || "Subaccount lookup failed.",
      };
    }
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

  /**
   * Update an existing settlement subaccount.
   *
   * Paystack's Update Subaccount endpoint takes `bank_code` (the create
   * endpoint uses `settlement_bank`). A 200 response is not proof that the
   * bank change was applied, so the subaccount is fetched again and the
   * stored account number and bank name are compared before success is
   * reported. A failed verification returns an error and callers must keep
   * the previous details.
   */
  async updatePaystackSubaccount(input: {
    subaccountCode: string;
    bankName: string;
    accountName: string;
    accountNumber: string;
    percentageCharge?: number;
  }): Promise<{
    success: boolean;
    subaccountCode?: string;
    verifiedAccountNumber?: string;
    verifiedBankName?: string;
    error?: string;
  }> {
    try {
      const bankCode = await this.resolveBankCode(input.bankName);
      if (!bankCode) {
        return {
          success: false,
          error: `Bank "${input.bankName}" is not supported for settlement accounts yet.`,
        };
      }

      const updateBody: PaystackObject = {
        business_name: input.accountName,
        bank_code: bankCode,
        account_number: input.accountNumber,
      };
      if (
        typeof input.percentageCharge === "number" &&
        Number.isFinite(input.percentageCharge) &&
        input.percentageCharge >= 0 &&
        input.percentageCharge <= 100
      ) {
        updateBody.percentage_charge = input.percentageCharge;
      }

      await this.request(
        `/subaccount/${encodeURIComponent(input.subaccountCode)}`,
        { method: "PUT", body: JSON.stringify(updateBody) },
      );

      // Read back from the provider: only the provider's stored state counts.
      const fetched = await this.request(
        `/subaccount/${encodeURIComponent(input.subaccountCode)}`,
      );
      const data = parseMetadata(fetched.data);

      const verifiedAccountNumber =
        typeof data.account_number === "string" ? data.account_number : "";
      const verifiedBankName =
        typeof data.settlement_bank === "string" ? data.settlement_bank : "";
      const verifiedCode =
        typeof data.subaccount_code === "string" ? data.subaccount_code : "";

      const normalize = (value: string) =>
        value.toLowerCase().replace(/[^a-z0-9]/g, "");

      if (
        verifiedAccountNumber.replace(/\s+/g, "") !==
        input.accountNumber.replace(/\s+/g, "")
      ) {
        return {
          success: false,
          error:
            "The provider did not confirm the new account number. The previous settlement details are unchanged.",
        };
      }

      if (
        verifiedBankName &&
        normalize(verifiedBankName) !== normalize(input.bankName)
      ) {
        return {
          success: false,
          error:
            "The provider did not confirm the new bank. The previous settlement details are unchanged.",
        };
      }

      if (verifiedCode && verifiedCode !== input.subaccountCode) {
        return {
          success: false,
          error:
            "The provider returned a different settlement account. The previous details are unchanged.",
        };
      }

      return {
        success: true,
        subaccountCode: verifiedCode || input.subaccountCode,
        verifiedAccountNumber,
        verifiedBankName: verifiedBankName || input.bankName,
      };
    } catch (error: any) {
      this.logger.error({ err: error }, "Paystack subaccount update failed");
      return {
        success: false,
        error: error.message || "Settlement account update failed.",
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

  /**
   * Settlements paid to one merchant subaccount. This reads Paystack's
   * settlement records; it never initiates a transfer. Currencies and
   * amounts are returned exactly as reported.
   */
  async listSettlements(
    input: ListSettlementsInput,
  ): Promise<ProviderSettlementList> {
    try {
      const params = new URLSearchParams({
        subaccount: input.subaccountCode,
        perPage: String(input.perPage ?? 50),
        page: String(input.page ?? 1),
      });
      if (input.status) params.set("status", input.status);
      if (input.from) params.set("from", input.from);
      if (input.to) params.set("to", input.to);

      const body = await this.request(`/settlement?${params.toString()}`);
      const rows = Array.isArray(body.data) ? body.data : [];

      return {
        success: true,
        settlements: rows
          .map((row) => parseMetadata(row))
          .map((row) => ({
            id: String(row.id ?? ""),
            status: String(row.status ?? "").toLowerCase(),
            currency: String(row.currency ?? "NGN").toUpperCase(),
            totalAmountMinor: Math.round(Number(row.total_amount ?? 0)),
            effectiveAmountMinor: Math.round(
              Number(row.effective_amount ?? 0),
            ),
            settlementDate:
              typeof row.settlement_date === "string"
                ? row.settlement_date
                : null,
            createdAt:
              typeof row.createdAt === "string" ? row.createdAt : null,
            updatedAt:
              typeof row.updatedAt === "string" ? row.updatedAt : null,
          }))
          .filter((settlement) => settlement.id.length > 0),
      };
    } catch (error) {
      this.logger.warn({ err: error }, "Paystack settlement lookup failed");
      return {
        success: false,
        error: "Settlement information is temporarily unavailable.",
      };
    }
  }

  /** Transactions that make up one settlement (the authoritative mapping). */
  async listSettlementTransactions(
    settlementId: string,
    options: { perPage?: number; page?: number } = {},
  ): Promise<ProviderSettlementTransactionList> {
    try {
      const params = new URLSearchParams({
        perPage: String(options.perPage ?? 100),
        page: String(options.page ?? 1),
      });
      const body = await this.request(
        `/settlement/${encodeURIComponent(settlementId)}/transactions?${params.toString()}`,
      );
      const rows = Array.isArray(body.data) ? body.data : [];
      const meta = parseMetadata(body.meta);
      const rawPageCount = Number(meta.pageCount ?? meta.page_count);

      return {
        success: true,
        transactions: rows
          .map((row) => parseMetadata(row))
          .map((row) => ({
            id: String(row.id ?? ""),
            reference: String(row.reference ?? ""),
            amountMinor: Math.round(Number(row.amount ?? 0)),
            currency: String(row.currency ?? "NGN").toUpperCase(),
            status: String(row.status ?? "").toLowerCase(),
          }))
          .filter((transaction) => transaction.reference.length > 0),
        pageCount:
          Number.isFinite(rawPageCount) && rawPageCount > 0
            ? Math.ceil(rawPageCount)
            : undefined,
      };
    } catch (error) {
      this.logger.warn(
        { err: error, settlementId },
        "Paystack settlement transactions lookup failed",
      );
      return {
        success: false,
        error: "Settlement information is temporarily unavailable.",
      };
    }
  }
}
