import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { AppServices } from "../app.js";
import { requirePaymentService, requireStore } from "../app.js";
import { ApiError } from "../errors.js";
import { publicRateLimiter } from "../middleware/rate-limit.js";
import { parseBody, parseParams } from "../middleware/validate.js";
import { sendData } from "../response.js";
import { checkoutSchema } from "./schemas.js";

const codeParamsSchema = z.object({
  code: z.string().trim().min(3).max(80).regex(/^[A-Za-z0-9_-]+$/),
});

const IDEMPOTENCY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

export function publicRouter(services: AppServices, _authenticate: RequestHandler) {
  const router = Router();
  router.use(publicRateLimiter(services.config));

  router.get("/payment-links/:code", async (req, res) => {
    const store = requireStore(services);
    const { code } = parseParams(req, codeParamsSchema);
    const record = await store.getPublicPaymentLink(code);

    if (!record) {
      throw ApiError.notFound("This payment link is unavailable.");
    }

    sendData(res, {
      ...record.link,
      businessName: record.businessName,
      providerConfigured: services.provider.configured,
      checkoutAvailable:
        record.link.status === "active" &&
        services.provider.configured &&
        Boolean(services.config.payments.successUrl && services.config.payments.cancelUrl),
    });
  });

  router.post("/payment-links/:code/checkout", async (req, res) => {
    const store = requireStore(services);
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

    const result = await paymentService.initializeGuestCheckout(
      record,
      {
        name: body.name,
        email: body.email,
        phone: body.phone ?? null,
      },
      idempotencyKey,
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

  return router;
}
