import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { PublicPaymentLink } from "../../contracts/index.js";
import type { AppServices } from "../app.js";
import {
  requireCurrencyService,
  requirePaymentService,
  requireStore,
} from "../app.js";
import type { PublicPaymentLinkRecord } from "../data/types.js";
import { ApiError } from "../errors.js";
import { publicRateLimiter } from "../middleware/rate-limit.js";
import { parseBody, parseParams, parseQuery } from "../middleware/validate.js";
import { sendData } from "../response.js";
import {
  checkoutSchema,
  fxQuoteSchema,
  paymentReferenceParamsSchema,
} from "./schemas.js";

const codeParamsSchema = z.object({
  code: z.string().trim().min(3).max(80).regex(/^[A-Za-z0-9_-]+$/),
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
    title: link.title,
    description: link.description,
    imageUrl: link.imageUrl,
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
    providerConfigured: false,
  };
}

function isExpired(expiresAt: string | null): boolean {
  return Boolean(expiresAt && new Date(expiresAt).getTime() <= Date.now());
}

export function publicRouter(services: AppServices, _authenticate: RequestHandler) {
  const router = Router();
  router.use(publicRateLimiter(services.config));

  router.get("/currencies", async (req, res) => {
    const currencyService = requireCurrencyService(services);
    const query = parseQuery(req, refreshQuerySchema);
    const catalog = await currencyService.getCatalog(query.refresh !== undefined);
    res.setHeader("Cache-Control", "public, max-age=60");
    sendData(res, catalog);
  });

  router.get("/payment-links/:code", async (req, res) => {
    const store = requireStore(services);
    const { code } = parseParams(req, codeParamsSchema);
    const record = await store.getPublicPaymentLink(code);

    if (!record) {
      throw ApiError.notFound("This payment link is unavailable.");
    }

    const safe = publicLink(record);
    const providerReady =
      services.provider.configured &&
      Boolean(services.config.payments.successUrl) &&
      services.config.payments.paystack.enabledCurrencies.length > 0;
    const checkoutAvailable =
      safe.status === "active" &&
      !isExpired(safe.expiresAt) &&
      providerReady;

    res.setHeader("Cache-Control", "no-store");
    sendData(res, {
      ...safe,
      providerConfigured: services.provider.configured,
      checkoutAvailable,
    });
  });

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

  router.post("/payments/:reference/verify", async (req, res) => {
    const paymentService = requirePaymentService(services);
    const { reference } = parseParams(req, paymentReferenceParamsSchema);
    const status = await paymentService.verifyPublicPayment(reference);
    res.setHeader("Cache-Control", "no-store");
    sendData(res, status);
  });

  return router;
}
