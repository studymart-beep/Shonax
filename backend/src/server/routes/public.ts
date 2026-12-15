import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { PublicPaymentLink } from "../../contracts/index.js";
import type { AppServices } from "../app.js";
import {
  requireCheckoutStorage,
  requireCurrencyService,
  requirePaymentService,
  requireStore,
} from "../app.js";
import type { PublicPaymentLinkRecord } from "../data/types.js";
import { ApiError } from "../errors.js";
import { createHash } from "node:crypto";
import { publicRateLimiter, uploadRateLimiter } from "../middleware/rate-limit.js";
import {
  allowedTypesForField,
  buildCheckoutStoragePath,
  isSupportedUploadMimeType,
  maxBytesForField,
  sanitizeOriginalFileName,
  validateUploadContent,
} from "../uploads/file-validation.js";
import { parseBody, parseParams, parseQuery } from "../middleware/validate.js";
import { normalizeSettlementCode } from "../payments/subaccount.js";
import { isPlatformCurrency } from "../payments/platform-currency.js";
import { RegistrationLimiter } from "../registration/registration-limiter.js";
import { sendData, sendError } from "../response.js";
import {
  checkoutSchema,
  fxQuoteSchema,
  paymentReferenceParamsSchema,
  registrationAttemptSchema,
  uploadAuthorizationSchema,
  uploadCompleteParamsSchema,
} from "./schemas.js";

const codeParamsSchema = z.object({
  code: z.string().trim().min(3).max(80).regex(/^[A-Za-z0-9_-]+$/),
});

const slugParamsSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/),
});

const refreshQuerySchema = z.object({
  refresh: z.enum(["1", "true"]).optional(),
});

const IDEMPOTENCY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

function publicLink(record: PublicPaymentLinkRecord): PublicPaymentLink {
  // Never expose owner ids, database ids or merchant-private fields here.
  const { link, businessName } = record;

  return {
    code: link.code,
    slug: link.slug ?? null,
    title: link.title,
    description: link.description,
    amountMinor: link.amountMinor,
    currency: link.currency,
    status: link.status,
    customFields: link.customFields,
    collectName: link.collectName,
    collectEmail: link.collectEmail,
    collectPhone: link.collectPhone,
    expiresAt: link.expiresAt,
    businessName,
    checkoutAvailable: false,
    currencySupported: false,
    providerConfigured: false,
    payoutReady: false,
  };
}

function isExpired(expiresAt: string | null): boolean {
  return Boolean(expiresAt && new Date(expiresAt).getTime() <= Date.now());
}

export function publicRouter(services: AppServices, _authenticate: RequestHandler) {
  const router = Router();
  router.use(publicRateLimiter(services.config));

  // One limiter per app instance. Registration itself is completed by
  // Supabase Auth in the browser; this endpoint is the app-level gate that
  // stops one person's repeated attempts from exhausting the shared
  // Supabase sign-up/email quota for everyone else.
  const registrationLimiter = new RegistrationLimiter({
    emailLimit: services.config.registration.emailLimit,
    emailWindowMs: services.config.registration.emailWindowMs,
    ipLimit: services.config.registration.ipLimit,
    ipWindowMs: services.config.registration.ipWindowMs,
  });

  /**
   * POST /public/registration/attempts
   *
   * Preflight check for the sign-up form. The response never contains
   * counters, other emails or internal keys: only an allow decision, or a
   * generic 429 with a Retry-After header.
   */
  router.post("/registration/attempts", async (req, res) => {
    const body = parseBody(req, registrationAttemptSchema);
    const decision = registrationLimiter.check(body.email, req.ip ?? null);

    if (!decision.allowed) {
      res.setHeader("Retry-After", String(decision.retryAfterSeconds));
      return sendError(
        res,
        429,
        "registration_rate_limited",
        "Too many registration attempts. Please wait and try again.",
      );
    }

    sendData(res, { allowed: true });
  });

  router.get("/currencies", async (req, res) => {
    const currencyService = requireCurrencyService(services);
    const query = parseQuery(req, refreshQuerySchema);
    const catalog = await currencyService.getCatalog(query.refresh !== undefined);
    res.setHeader("Cache-Control", "public, max-age=60");
    sendData(res, catalog);
  });

  /**
   * Build the buyer-safe link payload (availability included) for both the
   * legacy `/pay/<code>` page and the branded `/p/<slug>` page.
   */
  async function publicLinkPayload(
    record: PublicPaymentLinkRecord,
  ): Promise<PublicPaymentLink> {
    const store = requireStore(services);
    const safe = publicLink(record);
    const providerReady =
      services.provider.configured &&
      Boolean(services.config.payments.successUrl) &&
      services.config.payments.paystack.enabledCurrencies.length > 0;

    // Reflect the actual initialization requirements: for Paystack the
    // merchant must have a connected payout account with a subaccount,
    // otherwise initialization fails closed. A database error here fails
    // closed for display too (checkout itself will surface a 503), rather
    // than advertising a checkout that cannot initialize. Other providers
    // have no subaccount requirement.
    let payoutReady = services.provider.name !== "paystack";
    if (services.provider.name === "paystack") {
      try {
        const payoutAccount = await store.getPayoutAccount(record.ownerId);
        payoutReady = Boolean(
          normalizeSettlementCode(
            services.provider.name,
            payoutAccount.payout?.subaccountCode,
          ),
        );
      } catch {
        payoutReady = false;
      }
    }

    const currencySupported = isPlatformCurrency(safe.currency);

    const checkoutAvailable =
      safe.status === "active" &&
      !isExpired(safe.expiresAt) &&
      providerReady &&
      payoutReady &&
      currencySupported;

    return {
      ...safe,
      providerConfigured: services.provider.configured,
      currencySupported,
      payoutReady,
      checkoutAvailable,
    };
  }

  // Branded alias. Checkout itself keeps using the internal code returned
  // with the link, so no old URL or API contract changes.
  router.get("/payment-links/by-slug/:slug", async (req, res) => {
    const store = requireStore(services);
    const { slug } = parseParams(req, slugParamsSchema);
    const record = await store.getPublicPaymentLinkBySlug(slug.toLowerCase());

    if (!record) {
      throw ApiError.notFound("This payment link is unavailable.");
    }

    res.setHeader("Cache-Control", "no-store");
    sendData(res, await publicLinkPayload(record));
  });

  router.get("/payment-links/:code", async (req, res) => {
    const store = requireStore(services);
    const { code } = parseParams(req, codeParamsSchema);
    const record = await store.getPublicPaymentLink(code);

    if (!record) {
      throw ApiError.notFound("This payment link is unavailable.");
    }

    res.setHeader("Cache-Control", "no-store");
    sendData(res, await publicLinkPayload(record));
  });


  router.post(
    "/payment-links/:code/uploads",
    uploadRateLimiter(services.config),
    async (req, res) => {
      const store = requireStore(services);
      const storage = requireCheckoutStorage(services);
      const { code } = parseParams(req, codeParamsSchema);
      const body = parseBody(req, uploadAuthorizationSchema);
      const record = await store.getPublicPaymentLink(code);
      if (!record) throw ApiError.notFound("This payment link is unavailable.");
      const { link, ownerId } = record;
      if (link.status !== "active" || isExpired(link.expiresAt)) {
        throw ApiError.conflict("This payment link is not accepting payments.");
      }
      const field = link.customFields.find((entry) => entry.id === body.fieldId);
      if (!field || field.type !== "file") {
        throw ApiError.badRequest("This upload field does not belong to this payment link.");
      }
      if (!isSupportedUploadMimeType(body.contentType)) {
        throw new ApiError(400, "file_type_not_allowed", "Only PDF files are supported.");
      }
      const allowed = allowedTypesForField(field, services.config.uploads.allowedMimeTypes);
      if (!allowed.includes(body.contentType)) {
        throw new ApiError(400, "file_type_not_allowed", "This file type is not accepted for this field.");
      }
      const maxBytes = maxBytesForField(field, services.config.uploads.maxFileSizeMb);
      if (body.sizeBytes > maxBytes) {
        throw new ApiError(413, "file_too_large", `The file is larger than the ${Math.max(1, Math.floor(maxBytes / (1024 * 1024)))} MB limit for this field.`);
      }
      const storagePath = buildCheckoutStoragePath({
        ownerId,
        paymentLinkId: link.id,
        mime: body.contentType,
      });
      const expiresAt = new Date(Date.now() + services.config.uploads.retentionHours * 3_600_000).toISOString();
      const upload = await store.createCheckoutUpload({
        ownerId,
        paymentLinkId: link.id,
        fieldId: field.id,
        storagePath,
        originalName: sanitizeOriginalFileName(body.fileName),
        contentType: body.contentType,
        sizeBytes: body.sizeBytes,
        expiresAt,
      });
      const signed = await storage.createSignedUpload(storagePath);
      res.setHeader("Cache-Control", "no-store");
      sendData(res, {
        uploadId: upload.id,
        bucket: signed.bucket,
        path: signed.path,
        token: signed.token,
        uploadUrl: signed.uploadUrl,
        expiresAt: upload.expiresAt,
      }, 201);
    },
  );

  router.post(
    "/payment-links/:code/uploads/:uploadId/complete",
    uploadRateLimiter(services.config),
    async (req, res) => {
      const store = requireStore(services);
      const storage = requireCheckoutStorage(services);
      const { code, uploadId } = parseParams(req, uploadCompleteParamsSchema);
      const record = await store.getPublicPaymentLink(code);
      if (!record) throw ApiError.notFound("This payment link is unavailable.");
      const upload = await store.getCheckoutUpload(uploadId);
      if (!upload || upload.paymentLinkId !== record.link.id || upload.ownerId !== record.ownerId) {
        throw ApiError.notFound("Upload not found.");
      }
      if (upload.status === "verified") {
        res.setHeader("Cache-Control", "no-store");
        sendData(res, { uploadId: upload.id, status: "verified", contentType: upload.contentType, sizeBytes: upload.sizeBytes });
        return;
      }
      if (upload.status !== "pending") {
        throw ApiError.badRequest("This upload can no longer be used.");
      }
      if (new Date(upload.expiresAt).getTime() <= Date.now()) {
        await store.markCheckoutUploadRejected(upload.id);
        await storage.remove([upload.storagePath]).catch(() => undefined);
        throw new ApiError(400, "upload_expired", "This upload has expired. Please upload the file again.");
      }
      const field = record.link.customFields.find((entry) => entry.id === upload.fieldId);
      if (!field) {
        throw ApiError.badRequest("This upload field no longer belongs to this payment link.");
      }
      let buffer: Buffer;
      try {
        buffer = await storage.download(upload.storagePath);
      } catch {
        throw ApiError.badRequest("The uploaded file could not be found. Please upload it again.");
      }
      const allowed = allowedTypesForField(field, services.config.uploads.allowedMimeTypes);
      const maxBytes = maxBytesForField(field, services.config.uploads.maxFileSizeMb);
      const validation = validateUploadContent({ buffer, allowedMimeTypes: allowed, maxBytes });
      if (!validation.ok) {
        await store.markCheckoutUploadRejected(upload.id);
        await storage.remove([upload.storagePath]).catch(() => undefined);
        const code = validation.code === "file_too_large" ? "file_too_large" : validation.code === "file_type_not_allowed" ? "file_type_not_allowed" : "invalid_file_content";
        throw new ApiError(400, code as never, validation.message);
      }
      const checksumSha256 = createHash("sha256").update(buffer).digest("hex");
      await store.markCheckoutUploadVerified({
        id: upload.id,
        contentType: validation.contentType,
        sizeBytes: validation.sizeBytes,
        checksumSha256,
      });
      res.setHeader("Cache-Control", "no-store");
      sendData(res, {
        uploadId: upload.id,
        status: "verified",
        contentType: validation.contentType,
        sizeBytes: validation.sizeBytes,
        originalName: upload.originalName,
      });
    },
  );

  router.post("/fx/quotes", async (req, res) => {
    const store = requireStore(services);
    const currencyService = requireCurrencyService(services);
    const body = parseBody(req, fxQuoteSchema);
    const record = await store.getPublicPaymentLink(body.linkCode);
    if (!record) throw ApiError.notFound("This payment link is unavailable.");

    const quote = await currencyService.createQuote(
      record.ownerId,
      record.link,
      body.targetCurrency,
    );
    res.setHeader("Cache-Control", "no-store");
    sendData(res, quote, 201);
  });

  router.post("/payment-links/:code/checkout", async (req, res) => {
    const store = requireStore(services);
    const currencyService = requireCurrencyService(services);
    const paymentService = requirePaymentService(services);
    const { code } = parseParams(req, codeParamsSchema);
    const body = parseBody(req, checkoutSchema);

    const idempotencyKey = req.header("idempotency-key");
    if (!idempotencyKey || !IDEMPOTENCY_PATTERN.test(idempotencyKey)) {
      throw ApiError.badRequest(
        "An Idempotency-Key header of 8-128 URL-safe characters is required for checkout.",
      );
    }

    const record = await store.getPublicPaymentLink(code);
    if (!record) {
      throw ApiError.notFound("This payment link is unavailable.");
    }

    if (body.currency !== body.currency.toUpperCase()) {
      throw ApiError.badRequest("The checkout currency must be an uppercase ISO code.");
    }

    const quote = await currencyService.validateQuoteForCheckout(
      body.fxQuoteId,
      record.link,
    );

    if (body.currency !== quote.currency) {
      throw ApiError.badRequest(
        "The checkout currency does not match the locked FX quote.",
      );
    }

    const result = await paymentService.initializeGuestCheckout(
      record,
      {
        name: body.name ?? "",
        email: body.email,
        phone: body.phone ?? null,
        customFields: body.customFields,
        uploads: body.uploads,
      },
      idempotencyKey,
      quote,
    );

    sendData(
      res,
      {
        ...result,
        message: result.checkoutUrl
          ? "Continue to the secure payment provider to complete payment."
          : "Payment initialization is pending.",
      },
      201,
    );
  });

  router.get("/payments/:reference", async (req, res) => {
    const paymentService = requirePaymentService(services);
    const { reference } = parseParams(req, paymentReferenceParamsSchema);
    const status = await paymentService.getPublicPaymentStatus(reference);
    res.setHeader("Cache-Control", "no-store");
    sendData(res, status);
  });

  router.get("/payments/:reference/receipt.pdf", async (req, res) => {
    const paymentService = requirePaymentService(services);
    const { reference } = parseParams(req, paymentReferenceParamsSchema);
    const pdf = await paymentService.getPaymentDocument(reference);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="shonax-${reference}.pdf"`,
    );
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(pdf);
  });

  router.post("/payments/:reference/verify", async (req, res) => {
    const paymentService = requirePaymentService(services);
    const { reference } = parseParams(req, paymentReferenceParamsSchema);
    const status = await paymentService.verifyPublicPayment(reference);
    res.setHeader("Cache-Control", "no-store");
    sendData(res, status);
  });

  return router;
}
