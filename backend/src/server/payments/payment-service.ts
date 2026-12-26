import type {
  PaymentLinkField,
  PaymentStatus,
  PublicPaymentStatus,
  SettlementBank,
} from "../../contracts/index.js";
import type { AppConfig } from "../config.js";
import type {
  DataStore,
  FinancialAdjustmentInput,
  FxQuoteRecord,
  PublicPaymentLinkRecord,
  StoredPayment,
  StoredRefund,
} from "../data/types.js";
import { ApiError } from "../errors.js";
import { invalidateFinancialCaches } from "../cache/index.js";
import type { Logger } from "../logger.js";
import type { NotificationService } from "../notifications/notification-service.js";
import { calculateCommissionMinor } from "./commission.js";
import {
  documentKindForStatus,
  renderPaymentDocument,
} from "../receipts/payment-document.js";
import type { PaymentProvider, VerifiedWebhookEvent } from "./provider.js";
import { generatePaymentReference } from "./references.js";
import { normalizeRefundStatus } from "./refund-status.js";
import { normalizeSettlementCode } from "./subaccount.js";
import { assertPlatformCurrency } from "./platform-currency.js";

export type CheckoutAnswerValue = string | string[];

export type GuestCheckoutInput = {
  name: string;
  email: string;
  phone: string | null;
  customFields: Record<string, CheckoutAnswerValue>;
  uploads: Record<string, string>;
};

function linkHasExpired(expiresAt: string | null): boolean {
  return Boolean(expiresAt && new Date(expiresAt).getTime() <= Date.now());
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9\s().-]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/**
 * Number answers may carry ordinary formatting (phone numbers, dates,
 * account numbers): digits plus spaces, +, -, / and parentheses.
 */
const FORMATTED_NUMBER_PATTERN = /^[0-9+\-()/\s]+$/;
const PLAIN_NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;

export function isValidFormattedNumber(value: string): boolean {
  const trimmed = value.trim();
  return FORMATTED_NUMBER_PATTERN.test(trimmed) && /\d/.test(trimmed);
}

/**
 * Phone numbers are accepted in international formats (spaces, dashes,
 * dots, parentheses, optional leading +) but must contain a plausible
 * number of digits. Shared by the customer phone field and custom tel
 * fields so both entry points apply the same rule.
 */
export function isPlausiblePhoneNumber(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 5 || trimmed.length > 40) return false;
  if (!PHONE_PATTERN.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "").length;
  return digits >= 7 && digits <= 15;
}

function isFileType(type: PaymentLinkField["type"]): boolean {
  return type === "file";
}

function optionValues(field: PaymentLinkField): Set<string> {
  return new Set((field.options ?? []).map((option) => option.trim()));
}

function answerLength(field: PaymentLinkField, value: string): number {
  return value.trim().length;
}

/**
 * Validate buyer answers against the link's own field definitions. Unknown
 * keys are rejected so a browser cannot smuggle arbitrary data into a payment,
 * and required fields are enforced before a provider charge is created.
 *
 * File fields never accept inline values; they must be supplied through the
 * verified upload id map instead.
 */
export function validateCustomFieldResponses(
  fields: PaymentLinkField[],
  responses: Record<string, CheckoutAnswerValue>,
  uploads: Record<string, string> = {},
): { answers: Record<string, CheckoutAnswerValue>; fileUploadIds: string[] } {
  const definitions = new Map(fields.map((field) => [field.id, field]));

  for (const key of Object.keys(responses)) {
    if (!definitions.has(key)) {
      throw ApiError.badRequest(
        "One or more custom fields do not belong to this payment link.",
      );
    }
  }

  for (const key of Object.keys(uploads)) {
    if (!definitions.has(key)) {
      throw ApiError.badRequest(
        "One or more upload fields do not belong to this payment link.",
      );
    }
  }

  const cleaned: Record<string, CheckoutAnswerValue> = {};
  const fileUploadIds: string[] = [];

  for (const field of fields) {
    if (isFileType(field.type)) {
      if (responses[field.id] !== undefined) {
        throw ApiError.badRequest(
          `"${field.label}" must be submitted as a secure upload.`,
        );
      }
      const uploadId = uploads[field.id];
      if (uploadId) fileUploadIds.push(uploadId);
      continue;
    }

    if (uploads[field.id]) {
      throw ApiError.badRequest(`"${field.label}" does not accept file uploads.`);
    }

    const raw = responses[field.id];
    const isMulti = field.type === "checkbox";
    const list = Array.isArray(raw)
      ? raw.map((entry) => entry.trim()).filter(Boolean)
      : typeof raw === "string" && raw.trim()
        ? [raw.trim()]
        : [];

    if (isMulti) {
      if (Array.isArray(raw) === false && raw !== undefined) {
        throw ApiError.badRequest(`"${field.label}" must be a list of selections.`);
      }
      if (list.length === 0) {
        if (field.required) {
          throw ApiError.badRequest(`"${field.label}" is required.`);
        }
        continue;
      }

      const allowed = optionValues(field);
      const unique = [...new Set(list)];
      for (const value of unique) {
        if (!allowed.has(value)) {
          throw ApiError.badRequest(
            `"${value}" is not a valid option for "${field.label}".`,
          );
        }
      }
      cleaned[field.id] = unique;
      continue;
    }

    if (Array.isArray(raw)) {
      throw ApiError.badRequest(`"${field.label}" accepts a single value.`);
    }

    const value = list[0] ?? "";
    if (!value) {
      if (field.required) {
        throw ApiError.badRequest(`"${field.label}" is required.`);
      }
      continue;
    }

    const maxLength =
      field.maxLength ??
      (field.type === "textarea" ? 4_000 : field.type === "email" ? 254 : field.type === "tel" ? 40 : 500);

    if (answerLength(field, value) > maxLength) {
      throw ApiError.badRequest(
        `"${field.label}" must be ${maxLength} characters or fewer.`,
      );
    }

    if (field.minLength !== undefined && answerLength(field, value) < field.minLength) {
      throw ApiError.badRequest(
        `"${field.label}" must be at least ${field.minLength} characters.`,
      );
    }

    if (field.type === "email" && !EMAIL_PATTERN.test(value)) {
      throw ApiError.badRequest(`"${field.label}" must be a valid email address.`);
    }

    if (field.type === "tel" && !isPlausiblePhoneNumber(value)) {
      throw ApiError.badRequest(`"${field.label}" must be a valid phone number.`);
    }

    if (field.type === "number") {
      if (!isValidFormattedNumber(value)) {
        throw ApiError.badRequest(`"${field.label}" must be a number.`);
      }
      // Formatted values (0801 234 5678, 12/04/2026) are kept verbatim.
      // Numeric limits only apply to plain numeric answers.
      const trimmed = value.trim();
      if (PLAIN_NUMBER_PATTERN.test(trimmed) && (field.min !== undefined || field.max !== undefined)) {
        const parsed = Number(trimmed);
        if (field.min !== undefined && parsed < field.min) {
          throw ApiError.badRequest(`"${field.label}" must be at least ${field.min}.`);
        }
        if (field.max !== undefined && parsed > field.max) {
          throw ApiError.badRequest(`"${field.label}" must be at most ${field.max}.`);
        }
      }
    }

    if (field.type === "date") {
      if (!DATE_PATTERN.test(value) || Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())) {
        throw ApiError.badRequest(`"${field.label}" must be a valid date.`);
      }
    }

    if (field.type === "select" || field.type === "radio") {
      if (!optionValues(field).has(value)) {
        throw ApiError.badRequest(
          `"${value}" is not a valid option for "${field.label}".`,
        );
      }
    }

    cleaned[field.id] = value;
  }

  return { answers: cleaned, fileUploadIds };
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
    private readonly notifications: NotificationService | null = null,
  ) {}

  /**
   * Notifications must never change the outcome of a payment operation. A
   * delivery problem is logged and swallowed; the provider-verified status is
   * already persisted.
   */
  private async notifyPayment(
    payment: StoredPayment,
    status: PaymentStatus,
  ): Promise<void> {
    if (!this.notifications) return;
    try {
      await this.notifications.paymentStatusChanged(payment, status);
    } catch (error) {
      this.logger.warn(
        { err: error, paymentId: payment.id, status },
        "Payment notification could not be created",
      );
    }
    // Buyer confirmation is best-effort and independent: a delivery
    // problem here must never affect the verified payment outcome.
    try {
      await this.notifications.buyerPaymentEmail(payment, status);
    } catch (error) {
      this.logger.warn(
        { err: error, paymentId: payment.id, status },
        "Buyer payment email could not be queued",
      );
    }
  }

  /**
   * The single reconciliation core used by webhooks, callback/result-page
   * verification, the pending-payment sweep, and the admin reconcile
   * endpoint. The provider's verified response is authoritative: amount,
   * currency, and reference must match the SHONAX record before any
   * status is applied. Commission + settlement accrue exactly once, on
   * the transition into `successful`.
   */
  private async reconcileWithProvider(
    payment: StoredPayment,
    providerPaymentIdOverride?: string,
  ): Promise<{ status: PaymentStatus; mismatch: boolean }> {
    const providerPaymentId =
      providerPaymentIdOverride ?? payment.providerPaymentId;
    if (!providerPaymentId) {
      return { status: payment.status, mismatch: false };
    }

    const verified = await this.provider.verifyPayment(providerPaymentId);
    // Snapshot before any write: the transition guards below must compare
    // against the status as loaded, not whatever the store updates to.
    const previousStatus = payment.status;
    const referenceMismatch =
      Boolean(verified.providerReference) &&
      verified.providerReference !== payment.reference;
    // When Paystack passes the fee to the customer, `amount` is the
    // fee-inclusive total while `requested_amount` is what we initialized.
    // Compare the merchant amount, never the fee-inclusive total.
    const verifiedMerchantAmount =
      verified.requestedAmountMinor ?? verified.amountMinor;

    if (
      verifiedMerchantAmount !== payment.amountMinor ||
      verified.currency.toUpperCase() !== payment.currency.toUpperCase() ||
      referenceMismatch
    ) {
      this.logger.error(
        {
          paymentId: payment.id,
          expectedAmountMinor: payment.amountMinor,
          verifiedAmountMinor: verified.amountMinor,
          verifiedRequestedAmountMinor: verified.requestedAmountMinor ?? null,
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
        expectedStatus: previousStatus,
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
          verifiedRequestedAmountMinor: verified.requestedAmountMinor ?? null,
          expectedCurrency: payment.currency,
          verifiedCurrency: verified.currency,
          referenceMismatch,
        },
        ipAddress: null,
        userAgent: null,
      });
      await invalidateFinancialCaches(payment.ownerId);
      await this.notifyPayment(payment, "failed");
      return { status: "failed", mismatch: true };
    }

    const applied = await this.store.markPaymentVerified({
      paymentId: payment.id,
      status: verified.status,
      providerPaymentId: verified.providerPaymentId,
      providerStatus: verified.providerStatus,
      paymentMethod: verified.paymentMethod ?? null,
      expectedStatus: previousStatus,
    });

    if (!applied) {
      // A concurrent webhook/callback/sweep wrote a newer status first. Never
      // accrue or notify from this stale snapshot; report the stored status.
      const current = await this.store.getPaymentById(payment.id);
      return { status: current?.status ?? previousStatus, mismatch: false };
    }

    // Successful payments invalidate through accrueCommission below; every
    // other status change still alters cached payment history.
    if (verified.status !== "successful") {
      await invalidateFinancialCaches(payment.ownerId);
    }

    // Reconciliation evidence only. The actual fee and the fee-inclusive
    // customer charge are stored separately from the merchant amount and from
    // SHONAX commission; they are never added to either.
    if (
      verified.status === "successful" &&
      (verified.feeMinor != null || verified.chargedAmountMinor != null)
    ) {
      try {
        await this.store.recordProviderFee({
          paymentId: payment.id,
          ownerId: payment.ownerId,
          currency: payment.currency,
          providerFeeMinor: verified.feeMinor ?? 0,
          providerChargedMinor: verified.chargedAmountMinor ?? null,
        });
      } catch (error) {
        this.logger.warn(
          { err: error, paymentId: payment.id },
          "Provider fee could not be reconciled",
        );
      }
    }

    // Detect whether Paystack actually added its fee to the customer's total.
    // If it did not, the fee was deducted from the main account's share, so it
    // is recorded as a platform debit instead of being silently treated as
    // revenue. The merchant's 99% is never reduced by this entry.
    const feeMinor = verified.feeMinor ?? 0;
    const feeWasPassedToCustomer =
      verified.chargedAmountMinor != null &&
      verified.requestedAmountMinor != null &&
      verified.chargedAmountMinor > verified.requestedAmountMinor;

    if (
      verified.status === "successful" &&
      feeMinor > 0 &&
      !feeWasPassedToCustomer &&
      verified.requestedAmountMinor != null
    ) {
      try {
        await this.store.insertFinancialAdjustments([
          {
            adjustmentKey: `fee-not-passed:${payment.id}`,
            paymentId: payment.id,
            ownerId: payment.ownerId,
            kind: "processing_fee_variance",
            party: "platform",
            amountMinor: -feeMinor,
            currency: payment.currency,
            status: "applied",
            providerReference: verified.providerPaymentId,
            metadata: {
              requestedAmountMinor: verified.requestedAmountMinor,
              chargedAmountMinor: verified.chargedAmountMinor,
              providerFeeMinor: feeMinor,
            },
          },
        ]);
        await this.store.audit({
          actorId: null,
          actorRole: "system",
          action: "payment.processing_fee.not_passed_to_customer",
          resourceType: "payment",
          resourceId: payment.id,
          metadata: {
            requestedAmountMinor: verified.requestedAmountMinor,
            chargedAmountMinor: verified.chargedAmountMinor,
            providerFeeMinor: feeMinor,
          },
          ipAddress: null,
          userAgent: null,
        });
      } catch (error) {
        this.logger.warn(
          { err: error, paymentId: payment.id },
          "Processing-fee treatment could not be recorded",
        );
      }
    }

    if (verified.status === "successful" && previousStatus !== "successful") {
      await this.accrueCommission(payment);
    }

    if (previousStatus !== verified.status) {
      await this.notifyPayment(payment, verified.status);
    }

    return { status: verified.status, mismatch: false };
  }

  /**
   * Re-verify one payment by reference (admin-triggered reconciliation).
   * Read-only toward the provider; updates local state only from the
   * verified provider response.
   */
  async reconcileByReference(reference: string): Promise<PublicPaymentStatus> {
    const payment = await this.store.getPaymentByReference(reference);
    if (!payment || payment.provider !== this.provider.name) {
      throw ApiError.notFound("No SHONAX payment matches this reference.");
    }

    if (
      payment.status === "successful" ||
      payment.status === "refunded" ||
      payment.status === "partially_refunded" ||
      payment.status === "disputed" ||
      payment.status === "failed" ||
      payment.status === "cancelled"
    ) {
      return this.publicStatus(payment);
    }

    const result = await this.reconcileWithProvider(payment);
    const updated = await this.store.getPaymentByReference(payment.reference);
    void result;
    return this.publicStatus(updated ?? payment);
  }

  /**
   * Sweep: re-verify recent non-terminal payments against the provider.
   * This is the safety net for missed/failed webhooks (signature or
   * delivery failures, bank-transfer confirmation delays, customers who
   * never return to the result page). Returns how many payments changed
   * status. Per-payment failures are logged and skipped.
   */
  async reconcilePendingPayments(limit = 25): Promise<number> {
    const now = Date.now();
    const pending = await this.store.listPendingPaymentsForReconciliation({
      createdAfterIso: new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString(),
      createdBeforeIso: new Date(now - 60_000).toISOString(),
      limit,
    });

    let changed = 0;
    for (const payment of pending) {
      const before = payment.status;
      try {
        const result = await this.reconcileWithProvider(payment);
        if (result.status !== before) changed += 1;
      } catch (error) {
        this.logger.warn(
          { err: error, paymentId: payment.id, reference: payment.reference },
          "Pending payment reconciliation failed; will retry next sweep",
        );
      }
    }
    return changed;
  }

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

    // SHONAX is NGN-only. Historical foreign-currency links stay readable but
    // can never start a new transaction.
    assertPlatformCurrency(link.currency, {
      field: "currency",
      action: "checkout",
    });
    assertPlatformCurrency(quote.currency, {
      field: "currency",
      action: "checkout",
    });

    if (!this.provider.configured) {
      throw ApiError.providerUnconfigured(
        "Payments are temporarily unavailable. Please try again later.",
      );
    }

    // The callback/return URL is required to initialize a payment. Check
    // it before creating any payment/submission records or consuming the
    // FX quote, so a misconfigured deployment fails cleanly.
    if (!this.config.payments.successUrl) {
      throw ApiError.providerUnconfigured(
        "Payments are temporarily unavailable. Please try again later.",
      );
    }

    // Paystack splits go to the merchant's subaccount. Resolve it before any
    // record is created so a merchant without a connected payout account
    // fails closed instead of silently routing 100% to the platform account.
    // A stored value that is not a valid split identifier (for example a
    // legacy numeric provider id) is treated as not connected.
    const payoutAccount = await this.store.getPayoutAccount(ownerId);
    const subaccountCode = normalizeSettlementCode(
      this.provider.name,
      payoutAccount?.payout?.subaccountCode,
    );

    if (this.provider.name === "paystack" && !subaccountCode) {
      throw ApiError.conflict(
        "This merchant's payout account is not ready, so this payment cannot be received. The merchant must reconnect their settlement bank account. No amount has been charged.",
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

    // amount_minor is the merchant's requested amount: exactly what SHONAX
    // sends to Paystack. When the Paystack account is configured to pass
    // transaction fees to customers (dashboard setting), Paystack adds its fee
    // on top at checkout. SHONAX must not add a second fee.
    const netAmountMinor = quote.convertedAmountMinor;
    const commissionRateBps = await this.resolveCommissionRateBps();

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

    if (input.phone && !isPlausiblePhoneNumber(input.phone)) {
      throw ApiError.badRequest("Enter a valid phone number.");
    }

    const validated = validateCustomFieldResponses(
      link.customFields,
      input.customFields,
      input.uploads,
    );

    const fileFields = link.customFields.filter((field) =>
      isFileType(field.type),
    );
    const verifiedUploadIds: string[] = [];
    const fileAnswers: Record<string, string> = {};

    for (const field of fileFields) {
      const uploadId = input.uploads[field.id];
      if (!uploadId) {
        if (field.required) {
          throw ApiError.badRequest(`"${field.label}" requires a file upload.`);
        }
        continue;
      }

      const upload = await this.store.getCheckoutUpload(uploadId);
      if (
        !upload ||
        upload.ownerId !== ownerId ||
        upload.paymentLinkId !== link.id ||
        upload.fieldId !== field.id ||
        upload.status !== "verified"
      ) {
        throw ApiError.badRequest(
          `The upload for "${field.label}" is invalid or has not been verified.`,
        );
      }

      if (upload.expiresAt && new Date(upload.expiresAt).getTime() <= Date.now()) {
        throw ApiError.badRequest(
          `The upload for "${field.label}" expired. Please upload the file again.`,
        );
      }

      verifiedUploadIds.push(upload.id);
      fileAnswers[field.id] = upload.id;
    }

    if (validated.fileUploadIds.length !== verifiedUploadIds.length) {
      throw ApiError.badRequest("One or more uploads are not valid for this link.");
    }

    const submissionAnswers: Record<string, CheckoutAnswerValue> = {
      ...validated.answers,
      ...fileAnswers,
    };

    const submission = await this.store.createCheckoutSubmission({
      ownerId,
      paymentLinkId: link.id,
      paymentId: null,
      idempotencyKey,
      formVersion: link.formVersion,
      fieldSnapshot: link.customFields,
      answers: submissionAnswers,
      customerName: input.name || null,
      customerEmail: input.email,
      customerPhone: input.phone,
      amountMinor: link.amountMinor,
      currency: link.currency,
    });

    if (submission.created && verifiedUploadIds.length > 0) {
      const claimed = await this.store.claimCheckoutUploads({
        ownerId,
        linkId: link.id,
        submissionId: submission.id,
        uploadIds: verifiedUploadIds,
      });
      if (claimed.length !== verifiedUploadIds.length) {
        throw ApiError.conflict(
          "One or more uploaded files were already used for another checkout. Please upload them again.",
        );
      }
    }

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
      amountMinor: netAmountMinor,
      currency: quote.currency,
      baseAmountMinor: quote.baseAmountMinor,
      baseCurrency: quote.baseCurrency,
      fxQuoteId: quote.id,
      fxRate: quote.rate,
      fxRateSource: quote.source,
      fxRateAt: quote.sourceTimestamp,
      status: "pending",
      netAmountMinor,
      commissionRateBps,
      customerName: input.name || null,
      customerEmail: input.email,
      customerPhone: input.phone,
      description: link.title,
      idempotencyKey,
      customFieldResponses: Object.fromEntries(
        Object.entries(validated.answers).map(([fieldId, value]) => [
          fieldId,
          Array.isArray(value) ? value.join(", ") : value,
        ]),
      ),
    });

    await this.store.attachCheckoutSubmissionPayment({
      ownerId,
      submissionId: submission.id,
      paymentId: payment.id,
    });

    if (verifiedUploadIds.length > 0) {
      await this.store.attachCheckoutUploadsToPayment({
        ownerId,
        submissionId: submission.id,
        paymentId: payment.id,
      });
    }

    if (
      payment.currency !== quote.currency ||
      payment.amountMinor !== netAmountMinor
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
      await this.notifyPayment(payment, payment.status);
      return this.checkoutResult(payment, quote, null, submission.id);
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
        // The 1% split lives on the merchant's subaccount (percentage_charge).
        // Paystack adds its own processing fee on top at checkout when the
        // account's pass-fee setting is enabled; nothing fee-related is sent.
        ...(subaccountCode ? { subaccountCode } : {}),
      });

      await this.store.setPaymentCheckout({
        paymentId: payment.id,
        providerPaymentId: initialized.providerPaymentId,
        checkoutUrl: initialized.checkoutUrl,
      });

      await this.notifyPayment(payment, payment.status);

      return this.checkoutResult(payment, quote, initialized.checkoutUrl, submission.id);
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
    submissionId: string | null = null,
  ) {
    return {
      paymentId: payment.id,
      submissionId,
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

    if (recorded.duplicate && recorded.processedAt) {
      // Fully processed before: safe to acknowledge without reprocessing.
      return {
        received: true,
        duplicate: true,
        ignored: false,
        paymentStatus: null,
      };
    }

    const recordId = recorded.id;

    // Duplicate with no processed_at means a previous attempt failed or is
    // still in flight. Claim it atomically so only one worker reprocesses the
    // event; others acknowledge the duplicate without side effects.
    if (recorded.duplicate) {
      const claimed = await this.store.claimProviderEvent(
        recordId,
        recorded.processingError ?? null,
      );
      if (!claimed) {
        return {
          received: true,
          duplicate: true,
          ignored: false,
          paymentStatus: null,
        };
      }
    }

    try {
      // Unknown event families (transfers, customers, …) are acknowledged so
      // Paystack stops retrying them; they never touch payment state.
      if (event.eventKind === "other") {
        await this.store.finishProviderEvent(
          recordId,
          "processed",
          "Unsupported provider event type.",
        );
        return {
          received: true,
          duplicate: false,
          ignored: true,
          paymentStatus: null,
        };
      }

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
          recordId,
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

      // Refund and dispute events are independent of the charge status: a
      // payment that is already successful can still be refunded or
      // chargeback-disputed later. The old blanket "successful -> ignore"
      // check silently dropped those events.
      if (event.eventKind === "refund") {
        const status = await this.reconcileRefundEvent(payment, event);
        await this.store.finishProviderEvent(recordId, "processed");
        await this.store.audit({
          actorId: null,
          actorRole: "system",
          action: "payment.refund.webhook.processed",
          resourceType: "payment",
          resourceId: payment.id,
          metadata: {
            provider: this.provider.name,
            eventType: event.eventType,
            status,
          },
          ipAddress: null,
          userAgent: null,
        });
        return {
          received: true,
          duplicate: false,
          ignored: false,
          paymentStatus: status,
        };
      }

      if (event.eventKind === "dispute") {
        const status = await this.reconcileDisputeEvent(payment, event);
        await this.store.finishProviderEvent(recordId, "processed");
        await this.store.audit({
          actorId: null,
          actorRole: "system",
          action: "payment.dispute.webhook.processed",
          resourceType: "payment",
          resourceId: payment.id,
          metadata: {
            provider: this.provider.name,
            eventType: event.eventType,
            status,
          },
          ipAddress: null,
          userAgent: null,
        });
        return {
          received: true,
          duplicate: false,
          ignored: false,
          paymentStatus: status,
        };
      }

      const providerPaymentId =
        event.providerPaymentId ?? payment.providerPaymentId;

      if (!providerPaymentId) {
        await this.store.finishProviderEvent(
          recordId,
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

      // Never downgrade (or re-accrue) a payment that already reached a
      // post-payment state because of an out-of-order or late charge webhook.
      // Refund and dispute events were handled above.
      if (
        ["successful", "partially_refunded", "refunded", "disputed"].includes(
          payment.status,
        )
      ) {
        await this.store.finishProviderEvent(
          recordId,
          "processed",
          `Payment was already in a final state: ${payment.status}.`,
        );
        return {
          received: true,
          duplicate: false,
          ignored: true,
          paymentStatus: payment.status,
        };
      }

      const result = await this.reconcileWithProvider(payment, providerPaymentId);

      if (result.mismatch) {
        await this.store.finishProviderEvent(
          recordId,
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

      await this.store.finishProviderEvent(recordId, "processed");

      await this.store.audit({
        actorId: null,
        actorRole: "system",
        action: "payment.webhook.processed",
        resourceType: "payment",
        resourceId: payment.id,
        metadata: {
          provider: this.provider.name,
          eventType: event.eventType,
          status: result.status,
        },
        ipAddress: null,
        userAgent: null,
      });

      return {
        received: true,
        duplicate: false,
        ignored: false,
        paymentStatus: result.status,
      };
    } catch (error) {
      await this.store.finishProviderEvent(
        recordId,
        "failed",
        error instanceof Error ? error.message : "Webhook processing failed.",
      );
      throw error;
    }
  }

  /**
   * Apply a signature-verified refund event to the local refund record.
   * Provider evidence is the only input; a missing local row is created
   * rather than dropping the event.
   */
  private async reconcileRefundEvent(
    payment: StoredPayment,
    event: VerifiedWebhookEvent,
  ): Promise<PaymentStatus> {
    let status = normalizeRefundStatus(event.providerStatus ?? "");
    const reference = event.refundReference ?? null;

    let refund: StoredRefund | null = reference
      ? await this.store.findRefundByProviderReference(reference, payment.id)
      : null;
    if (!refund && event.amountMinor) {
      refund = await this.store.findPendingRefundForPayment(
        payment.id,
        event.amountMinor,
      );
    }

    const amountMinor = event.amountMinor ?? refund?.amountMinor ?? 0;
    const currency = event.currency ?? refund?.currency ?? payment.currency;

    if (amountMinor <= 0) {
      throw new Error("Refund webhook is missing a valid amount.");
    }

    if (currency !== payment.currency) {
      throw new Error("Refund webhook currency did not match the payment.");
    }

    const refundableAmountMinor =
      payment.providerChargedMinor ?? payment.amountMinor;

    // For a known refund, verify the provider's authoritative refund record
    // when the provider supports it. This prevents a spoofed/mismatched event
    // from forcing local state without provider confirmation.
    if (refund?.providerRefundId && this.provider.getRefundStatus) {
      const current = await this.provider.getRefundStatus(refund.providerRefundId);
      const verifiedStatus = normalizeRefundStatus(current.status);
      if (current.reference && reference && current.reference !== reference) {
        throw new Error("Refund webhook reference did not match the provider refund.");
      }
      status = verifiedStatus;
    }

    if (refund) {
      if (amountMinor !== refund.amountMinor) {
        throw new Error("Refund webhook amount did not match the local refund.");
      }
      if (currency !== refund.currency) {
        throw new Error("Refund webhook currency did not match the local refund.");
      }
    } else {
      const existingRefunds = await this.store.sumRefundsForPayment(payment.id, [
        "pending",
        "succeeded",
      ]);
      if (existingRefunds + amountMinor > refundableAmountMinor) {
        throw new Error("Refund webhook amount exceeds the refundable payment amount.");
      }
    }

    if (!refund) {
      if (amountMinor <= 0) {
        this.logger.warn(
          { paymentId: payment.id, eventType: event.eventType },
          "Refund webhook had no matching refund and no amount; leaving a retry record",
        );
        throw new Error("Refund webhook could not be matched to a refund.");
      }

      try {
        const id = await this.store.adminCreateRefund({
          paymentId: payment.id,
          ownerId: payment.ownerId,
          amountMinor,
          currency,
          reason: "Provider refund notification",
          actorId: null,
          providerRefundId: event.refundId ?? null,
          providerRefundReference: reference,
          status,
        });
        refund = {
          id,
          paymentId: payment.id,
          ownerId: payment.ownerId,
          amountMinor,
          currency,
          status,
          reason: "Provider refund notification",
          providerRefundId: event.refundId ?? null,
          providerRefundReference: reference,
          createdAt: new Date().toISOString(),
        };
      } catch (error) {
        // A concurrent delivery may have inserted it first.
        refund = reference
          ? await this.store.findRefundByProviderReference(reference)
          : await this.store.findPendingRefundForPayment(payment.id, amountMinor);
        if (!refund) throw error;
      }
    } else {
      await this.store.adminUpdateRefund(refund.id, {
        status,
        providerRefundId: event.refundId ?? refund.providerRefundId,
        providerRefundReference: reference ?? refund.providerRefundReference,
      });
    }

    if (status === "succeeded") {
      await this.applySucceededRefunds(payment.id);
    }

    const updated = await this.store.getPaymentById(payment.id);
    return updated?.status ?? payment.status;
  }

  /**
   * Rebuild the append-only refund ledger for a payment from all succeeded
   * refunds. Deterministic per-refund keys make it safe to replay.
   *
   * The merchant settlement and platform commission are reversed in the
   * same proportions they were accrued. A refund beyond the merchant amount
   * (the customer-paid fee) is recorded as a platform fee loss, never
   * silently deducted from the merchant.
   */
  async applySucceededRefunds(paymentId: string): Promise<void> {
    const payment = await this.store.getPaymentById(paymentId);
    if (!payment) return;

    const refunds = await this.store.listRefundsForPayment(paymentId, [
      "succeeded",
    ]);
    if (refunds.length === 0) return;

    const netAmountMinor =
      payment.netAmountMinor ??
      payment.amountMinor;
    const accruedCommission = await this.store.getCommissionForPayment(paymentId);
    // Fallback for a missing ledger row (e.g. a race with accrual): use the
    // same rate the payment was charged with, never an arbitrary 0%.
    const commissionMinor =
      accruedCommission ??
      calculateCommissionMinor(
        netAmountMinor,
        payment.commissionRateBps ?? (await this.resolveCommissionRateBps()),
      );

    const entries: FinancialAdjustmentInput[] = [];
    let running = 0;

    for (const refund of refunds) {
      const prior = running;
      running += refund.amountMinor;

      const priorCovered = Math.min(prior, netAmountMinor);
      const covered = Math.min(running, netAmountMinor);
      const priorPlatform =
        netAmountMinor > 0
          ? Math.floor((commissionMinor * priorCovered) / netAmountMinor)
          : 0;
      const platform =
        netAmountMinor > 0
          ? Math.floor((commissionMinor * covered) / netAmountMinor)
          : 0;
      const priorMerchant = priorCovered - priorPlatform;
      const merchant = covered - platform;

      if (platform - priorPlatform !== 0) {
        entries.push({
          adjustmentKey: `refund:${refund.id}:platform`,
          paymentId,
          ownerId: payment.ownerId,
          refundId: refund.id,
          kind: "refund",
          party: "platform",
          amountMinor: -(platform - priorPlatform),
          currency: refund.currency,
          status: "applied",
          providerReference: refund.providerRefundReference,
        });
      }

      if (merchant - priorMerchant !== 0) {
        entries.push({
          adjustmentKey: `refund:${refund.id}:merchant`,
          paymentId,
          ownerId: payment.ownerId,
          refundId: refund.id,
          kind: "refund",
          party: "merchant",
          amountMinor: -(merchant - priorMerchant),
          currency: refund.currency,
          status: "applied",
          providerReference: refund.providerRefundReference,
        });
      }

      // Paystack does not return its processing fee on a refund. Once the
      // refund passes the merchant amount, the extra is money the platform
      // fronted and cannot recover from the merchant.
      const priorExcess = Math.max(prior - netAmountMinor, 0);
      const excess = Math.max(running - netAmountMinor, 0);
      if (excess > priorExcess) {
        entries.push({
          adjustmentKey: `refund:${refund.id}:fee-loss`,
          paymentId,
          ownerId: payment.ownerId,
          refundId: refund.id,
          kind: "processing_fee_variance",
          party: "platform",
          amountMinor: -(excess - priorExcess),
          currency: refund.currency,
          status: "applied",
          providerReference: refund.providerRefundReference,
        });
      }
    }

    await this.store.insertFinancialAdjustments(entries);
    // Refund ledger changed: drop every cached financial read model.
    await invalidateFinancialCaches(payment.ownerId);

    const totalRefunded = refunds.reduce(
      (sum, refund) => sum + refund.amountMinor,
      0,
    );
    if (
      !["successful", "partially_refunded", "refunded", "disputed"].includes(
        payment.status,
      )
    ) {
      return;
    }

    const nextStatus: PaymentStatus =
      totalRefunded >= payment.amountMinor
        ? "refunded"
        : totalRefunded > 0
          ? "partially_refunded"
          : payment.status;

    // An open dispute owns the status until it resolves; the ledger above is
    // still updated so the money is never lost from the books.
    if (payment.status === "disputed" || nextStatus === payment.status) return;

    const applied = await this.store.markPaymentVerified({
      paymentId: payment.id,
      status: nextStatus,
      providerPaymentId: payment.providerPaymentId,
      providerStatus: `refund:${nextStatus}`,
      paymentMethod: payment.paymentMethod ?? undefined,
      expectedStatus: payment.status,
    });

    if (applied) {
      await invalidateFinancialCaches(payment.ownerId);
    }

    if (applied && this.notifications) {
      try {
        await this.notifications.buyerPaymentEmail(
          { ...payment, status: nextStatus },
          nextStatus,
        );
      } catch (error) {
        this.logger.warn(
          { err: error, paymentId: payment.id },
          "Buyer refund email could not be queued",
        );
      }
    }
  }

  /**
   * Apply a signature-verified dispute event.
   *
   * A chargeback is a hold, not a refund: the amount is recorded as a pending
   * adjustment. Winning reverses the hold; losing applies it. The original
   * payment row and receipt are never deleted.
   */
  private async reconcileDisputeEvent(
    payment: StoredPayment,
    event: VerifiedWebhookEvent,
  ): Promise<PaymentStatus> {
    const amountMinor = event.amountMinor ?? 0;
    if (amountMinor <= 0) {
      this.logger.warn(
        { paymentId: payment.id, eventType: event.eventType },
        "Dispute webhook did not include a positive amount",
      );
      return payment.status;
    }

    const currency = event.currency ?? payment.currency;
    if (currency !== payment.currency) {
      throw new Error("Dispute webhook currency did not match the payment.");
    }

    const maxAmountMinor = payment.providerChargedMinor ?? payment.amountMinor;
    if (amountMinor > maxAmountMinor) {
      throw new Error("Dispute webhook amount exceeds the collected payment amount.");
    }

    const rawStatus = (event.providerStatus ?? "").toLowerCase();
    const resolution = (event.resolution ?? "").toLowerCase();

    let status: string;
    if (
      rawStatus === "resolved" ||
      resolution.length > 0 ||
      rawStatus === "won" ||
      rawStatus === "lost"
    ) {
      if (
        rawStatus === "won" ||
        ["declined", "won"].includes(resolution)
      ) {
        status = "won";
      } else if (
        rawStatus === "lost" ||
        ["merchant-accepted", "accepted", "lost"].includes(resolution)
      ) {
        status = "lost";
      } else {
        status = "closed";
      }
    } else if (rawStatus.includes("awaiting") || rawStatus.includes("pending")) {
      status = "under_review";
    } else {
      status = "open";
    }

    const dispute = await this.store.upsertDispute({
      paymentId: payment.id,
      ownerId: payment.ownerId,
      providerDisputeId: event.disputeId ?? null,
      amountMinor,
      currency: event.currency ?? payment.currency,
      status,
      reason: typeof event.payload.data === "object" && event.payload.data
        ? ((event.payload.data as Record<string, unknown>).message as string | undefined) ?? null
        : null,
      resolution: event.resolution ?? null,
    });

    const finalState: "pending" | "applied" | "reversed" =
      status === "won"
        ? "reversed"
        : status === "lost"
          ? "applied"
          : "pending";

    await this.applyDisputeAdjustments(dispute, payment, finalState);

    const current = await this.store.getPaymentById(payment.id);
    if (!current) return payment.status;

    if (status === "won") {
      const refunded = await this.store.sumRefundsForPayment(payment.id, [
        "succeeded",
      ]);
      // A dispute can only exist for a collected payment, so zero refunds
      // restores "successful" even when a historical row has no verified_at.
      const restored: PaymentStatus =
        refunded >= current.amountMinor
          ? "refunded"
          : refunded > 0
            ? "partially_refunded"
            : "successful";

      if (restored !== current.status && current.status === "disputed") {
        await this.store.markPaymentVerified({
          paymentId: current.id,
          status: restored,
          providerPaymentId: current.providerPaymentId,
          providerStatus: `dispute:won:${restored}`,
          paymentMethod: current.paymentMethod ?? undefined,
          expectedStatus: current.status,
        });
        await invalidateFinancialCaches(current.ownerId);
      }
      return restored;
    }

    if (
      current.status === "successful" ||
      current.status === "partially_refunded"
    ) {
      const applied = await this.store.markPaymentVerified({
        paymentId: current.id,
        status: "disputed",
        providerPaymentId: current.providerPaymentId,
        providerStatus: `dispute:${status}`,
        paymentMethod: current.paymentMethod ?? undefined,
        expectedStatus: current.status,
      });
      if (applied) {
        await invalidateFinancialCaches(current.ownerId);
      }
      if (applied && this.notifications) {
        try {
          await this.notifications.paymentStatusChanged(current, "disputed");
        } catch (error) {
          this.logger.warn(
            { err: error, paymentId: current.id },
            "Dispute notification could not be created",
          );
        }
      }
    }

    return "disputed";
  }

  private async applyDisputeAdjustments(
    dispute: {
      id: string;
      providerDisputeId: string | null;
      amountMinor: number;
      currency: string;
    },
    payment: StoredPayment,
    finalState: "pending" | "applied" | "reversed",
  ): Promise<void> {
    const commissionMinor =
      (await this.store.getCommissionForPayment(payment.id)) ?? 0;
    const netAmountMinor =
      payment.netAmountMinor ??
      payment.amountMinor;
    const covered = Math.min(dispute.amountMinor, netAmountMinor);
    const platform =
      netAmountMinor > 0
        ? Math.floor((commissionMinor * covered) / netAmountMinor)
        : 0;
    const merchant = covered - platform;
    const identity = dispute.providerDisputeId ?? dispute.id;
    // A chargeback is for the charged amount, which can exceed the merchant
    // amount by the customer-paid fee. The platform fronts that difference.
    const excess = Math.max(dispute.amountMinor - netAmountMinor, 0);

    const keys = [
      `dispute:${identity}:platform`,
      `dispute:${identity}:merchant`,
      ...(excess > 0 ? [`dispute:${identity}:fee`] : []),
    ];

    const entries: FinancialAdjustmentInput[] = [
      {
        adjustmentKey: keys[0]!,
        paymentId: payment.id,
        ownerId: payment.ownerId,
        disputeId: dispute.id,
        kind: "dispute_hold",
        party: "platform",
        amountMinor: -platform,
        currency: dispute.currency,
        status: "pending",
        providerReference: dispute.providerDisputeId,
      },
      {
        adjustmentKey: keys[1]!,
        paymentId: payment.id,
        ownerId: payment.ownerId,
        disputeId: dispute.id,
        kind: "dispute_hold",
        party: "merchant",
        amountMinor: -merchant,
        currency: dispute.currency,
        status: "pending",
        providerReference: dispute.providerDisputeId,
      },
    ];

    if (excess > 0) {
      entries.push({
        adjustmentKey: keys[2]!,
        paymentId: payment.id,
        ownerId: payment.ownerId,
        disputeId: dispute.id,
        kind: "dispute_hold",
        party: "platform",
        amountMinor: -excess,
        currency: dispute.currency,
        status: "pending",
        providerReference: dispute.providerDisputeId,
      });
    }

    await this.store.insertFinancialAdjustments(entries);
    await invalidateFinancialCaches(payment.ownerId);

    if (finalState !== "pending") {
      await this.store.setFinancialAdjustmentStatus(keys, finalState);
    }
  }

  private async publicStatus(payment: StoredPayment): Promise<PublicPaymentStatus> {
    const link = payment.paymentLinkId
      ? await this.store.getPaymentLink(payment.ownerId, payment.paymentLinkId)
      : null;

    let businessName: string | null = null;
    if (link?.code) {
      try {
        const record = await this.store.getPublicPaymentLink(link.code);
        businessName = record?.businessName ?? null;
      } catch {
        businessName = null;
      }
    }

    return {
      reference: payment.reference,
      status: payment.status,
      paymentLinkCode: link?.code ?? null,
      paymentLinkSlug: link?.slug ?? null,
      paymentLinkTitle: link?.title ?? null,
      businessName,
      amountMinor: payment.amountMinor,
      chargedAmountMinor: payment.providerChargedMinor,
      processingFeeMinor:
        payment.providerChargedMinor !== null && payment.providerFeeMinor !== null
          ? payment.providerFeeMinor
          : null,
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
   * Verified payment document (paid receipt / failed confirmation /
   * cancelled confirmation) rendered from the stored record. The
   * unguessable payment reference is the access capability, consistent
   * with the public status endpoint; contents always come from the
   * database record, never from request input.
   */
  async getPaymentDocument(reference: string): Promise<Buffer> {
    const payment = await this.store.getPaymentByReference(reference);
    if (!payment || payment.provider !== this.provider.name) {
      throw ApiError.notFound("No SHONAX payment matches this reference.");
    }

    if (!documentKindForStatus(payment.status)) {
      throw ApiError.conflict(
        "A payment document is available once the payment outcome has been verified.",
      );
    }

    let businessName: string | null = null;
    let description: string | null = payment.description ?? null;
    if (payment.paymentLinkId) {
      const link = await this.store.getPaymentLink(
        payment.ownerId,
        payment.paymentLinkId,
      );
      description = link?.title ?? description;
      if (link?.code) {
        try {
          const record = await this.store.getPublicPaymentLink(link.code);
          businessName = record?.businessName ?? null;
        } catch {
          businessName = null;
        }
      }
    }

    return renderPaymentDocument({
      status: payment.status,
      reference: payment.reference,
      amountMinor: payment.amountMinor,
      chargedAmountMinor: payment.providerChargedMinor,
      processingFeeMinor: payment.providerFeeMinor,
      currency: payment.currency,
      businessName,
      description,
      customerName: payment.customerName,
      customerEmail: payment.customerEmail,
      paymentMethod: payment.paymentMethod,
      createdAt: payment.createdAt,
      verifiedAt: payment.verifiedAt,
    });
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
      payment.status === "disputed" ||
      payment.status === "failed" ||
      payment.status === "cancelled"
    ) {
      return this.publicStatus(payment);
    }

    if (!payment.providerPaymentId) {
      return this.publicStatus(payment);
    }

    const result = await this.reconcileWithProvider(payment);
    if (result.mismatch) {
      throw new ApiError(
        409,
        "payment_provider_error",
        "We couldn't match this payment to our records, so it was not marked successful.",
      );
    }

    const updated = await this.store.getPaymentByReference(payment.reference);
    return this.publicStatus(updated ?? payment);
  }

  /**
   * Single source of truth for the commission rate: the database
   * `platform_settings` row, falling back to the env-configured rate only
   * when settings cannot be read. The same rate drives the commission
   * ledger, the merchant settlement share, and (at subaccount creation)
   * the provider split percentage — never charged twice.
   */
  private async resolveCommissionRateBps(): Promise<number> {
    try {
      const settings = await this.store.adminGetPlatformSettings();
      return settings.commissionRateBps;
    } catch {
      return this.config.commissionRateBps;
    }
  }

  private async accrueCommission(payment: StoredPayment): Promise<void> {
    // The commission and merchant share apply to the merchant amount, never
    // to the processing fee the customer paid on top. Historical rows have no
    // net_amount_minor and no fee, so they fall back to the full amount.
    const netAmountMinor = payment.netAmountMinor ?? payment.amountMinor;
    // Paystack already executed the split with the snapshot rate. Using the
    // current setting here would make the ledger disagree with the money.
    const rateBps =
      payment.commissionRateBps ?? (await this.resolveCommissionRateBps());
    const commissionMinor = calculateCommissionMinor(netAmountMinor, rateBps);

    await this.store.createCommission({
      paymentId: payment.id,
      ownerId: payment.ownerId,
      rateBps,
      amountMinor: commissionMinor,
      currency: payment.currency,
    });

    // Ledger entry for the merchant's pending settlement share (merchant
    // amount minus commission). Idempotent per payment; records the split
    // that the provider executes — it does not initiate a transfer.
    await this.store.recordSettlementForPayment({
      paymentId: payment.id,
      ownerId: payment.ownerId,
      reference: payment.reference,
      amountMinor: netAmountMinor - commissionMinor,
      currency: payment.currency,
      provider: this.provider.name,
      commissionBps: rateBps,
    });

    // A collected payment changes merchant balances, payout records and the
    // admin summaries at once.
    await invalidateFinancialCaches(payment.ownerId);
  }

  async resolveBankAccount(
    ownerId: string,
    bankName: string,
    accountNumber: string,
  ): Promise<{ success: boolean; verifiedAccountName?: string; error?: string }> {
    if (!this.provider.configured) {
      return { success: false, error: "Payment provider is not configured." };
    }
    if (this.provider.resolveBankAccount) {
      return this.provider.resolveBankAccount(ownerId, bankName, accountNumber);
    }
    return { success: false, error: "Bank account resolution is not supported by this provider." };
  }

  async listSettlementBanks(
    currency = "NGN",
  ): Promise<{ banks: SettlementBank[]; message?: string }> {
    if (!this.provider.configured) {
      return { banks: [], message: "Payment provider is not configured." };
    }
    if (!this.provider.listBanks) {
      return { banks: [] };
    }

    const result = await this.provider.listBanks(currency);
    return {
      banks: result.banks ?? [],
      ...(result.error ? { message: result.error } : {}),
    };
  }

  private async findExistingSubaccount(
    bankName: string,
    accountNumber: string,
  ): Promise<string | null> {
    if (!this.provider.findPaystackSubaccount) return null;
    try {
      const result = await this.provider.findPaystackSubaccount({
        bankName,
        accountNumber,
      });
      return result.success
        ? normalizeSettlementCode("paystack", result.subaccountCode)
        : null;
    } catch {
      // Lookup is a safety net, never a reason to block onboarding.
      return null;
    }
  }

  async createPaystackSubaccount(
    ownerId: string,
    bankName: string,
    accountName: string,
    accountNumber: string,
  ): Promise<{ success: boolean; subaccountCode?: string; error?: string }> {
    if (!this.provider.configured) {
      return { success: false, error: "Payment provider is not configured." };
    }
    if (!this.provider.createPaystackSubaccount) {
      return { success: false, error: "Subaccount creation is not supported by this provider." };
    }

    // The split percentage configured on the subaccount must agree with
    // the ledger commission rate (single source of truth above).
    const rateBps = await this.resolveCommissionRateBps();

    // Adopt an existing provider subaccount for the same bank account before
    // creating another one. This makes a retry after a lost response or a
    // failed local save safe and prevents duplicate subaccounts.
    const existing = await this.findExistingSubaccount(bankName, accountNumber);
    if (existing) {
      return { success: true, subaccountCode: existing };
    }

    const created = await this.provider.createPaystackSubaccount(
      ownerId,
      bankName,
      accountName,
      accountNumber,
      rateBps / 100,
    );

    if (created.success) return created;

    // Creation may have succeeded at the provider even though the response
    // was lost. Look once more before reporting failure.
    const recovered = await this.findExistingSubaccount(bankName, accountNumber);
    if (recovered) {
      return { success: true, subaccountCode: recovered };
    }

    return created;
  }

  async updatePaystackSubaccount(input: {
    subaccountCode: string;
    bankName: string;
    accountName: string;
    accountNumber: string;
  }): Promise<{
    success: boolean;
    verifiedAccountNumber?: string;
    verifiedBankName?: string;
    error?: string;
  }> {
    if (!this.provider.configured) {
      return { success: false, error: "Payment provider is not configured." };
    }
    if (!this.provider.updatePaystackSubaccount) {
      return {
        success: false,
        error: "Settlement account updates are not supported by this provider.",
      };
    }

    const rateBps = await this.resolveCommissionRateBps();
    const result = await this.provider.updatePaystackSubaccount({
      ...input,
      percentageCharge: rateBps / 100,
    });

    return {
      success: result.success,
      verifiedAccountNumber: result.verifiedAccountNumber,
      verifiedBankName: result.verifiedBankName,
      error: result.error,
    };
  }

  async reconcile(payment: StoredPayment): Promise<PaymentStatus> {
    if (!payment.providerPaymentId) {
      throw ApiError.conflict("This payment has no provider reference to reconcile.");
    }

    const result = await this.reconcileWithProvider(payment);
    return result.status;
  }
}
