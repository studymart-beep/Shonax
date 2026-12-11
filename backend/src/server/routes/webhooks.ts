import { Router } from "express";
import { z } from "zod";
import type { AppServices } from "../app.js";
import { requirePaymentService } from "../app.js";
import { ApiError } from "../errors.js";
import { parseParams } from "../middleware/validate.js";
import { sendData } from "../response.js";

const providerParamsSchema = z.object({
  provider: z.string().trim().min(1).max(40),
});

/**
 * Provider webhook endpoint.
 *
 * Public by design: authenticity is established by the provider signature over
 * the raw request body, never by a client-supplied status. A browser cannot
 * call this endpoint successfully without the provider's webhook secret.
 */
export function webhooksRouter(services: AppServices) {
  const router = Router();

  router.post("/payments/:provider", async (req, res) => {
    const paymentService = requirePaymentService(services);
    const { provider } = parseParams(req, providerParamsSchema);

    if (provider !== services.provider.name || !services.provider.configured) {
      throw ApiError.notFound("This payment webhook provider is not configured.");
    }

    if (!req.rawBody) {
      throw ApiError.badRequest("The webhook raw body could not be verified.");
    }

    const result = await paymentService.processWebhook(
      req.rawBody,
      req.headers as Record<string, string | string[] | undefined>,
    );

    sendData(res, result);
  });

  return router;
}
