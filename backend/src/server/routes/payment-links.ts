import { Router, type RequestHandler } from "express";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireStore } from "../app.js";
import { ApiError } from "../errors.js";
import { parseBody, parseParams, parseQuery } from "../middleware/validate.js";
import { generatePaymentLinkCode } from "../payments/references.js";
import { sendData } from "../response.js";
import {
  paginationSchema,
  paymentLinkCreateSchema,
  paymentLinkUpdateSchema,
  uuidSchema,
} from "./schemas.js";
import { z } from "zod";

const idParamsSchema = z.object({ id: uuidSchema });

export function paymentLinksRouter(
  services: AppServices,
  authenticate: RequestHandler,
) {
  const router = Router();
  router.use(authenticate);

  router.get("/", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.listPaymentLinks(auth.userId, options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.post("/", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const body = parseBody(req, paymentLinkCreateSchema);

    const link = await store.createPaymentLink(auth.userId, {
      code: generatePaymentLinkCode(),
      title: body.title,
      description: body.description ?? null,
      amountMinor: body.amountMinor,
      currency: body.currency,
      status: body.status,
      customFields: body.customFields,
      expiresAt: body.expiresAt ?? null,
    });

    await store.audit({
      ...auditActor(req),
      action: "payment_link.created",
      resourceType: "payment_link",
      resourceId: link.id,
      metadata: { currency: link.currency, amountMinor: link.amountMinor },
    });

    sendData(res, link, 201);
  });

  router.get("/:id", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const link = await store.getPaymentLink(auth.userId, id);
    if (!link) throw ApiError.notFound("Payment link not found.");
    sendData(res, link);
  });

  router.patch("/:id", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const body = parseBody(req, paymentLinkUpdateSchema);
    const link = await store.updatePaymentLink(auth.userId, id, body);
    if (!link) throw ApiError.notFound("Payment link not found.");

    await store.audit({
      ...auditActor(req),
      action: "payment_link.updated",
      resourceType: "payment_link",
      resourceId: link.id,
      metadata: { fields: Object.keys(body) },
    });

    sendData(res, link);
  });

  router.delete("/:id", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const deleted = await store.deletePaymentLink(auth.userId, id);
    if (!deleted) throw ApiError.notFound("Payment link not found.");

    await store.audit({
      ...auditActor(req),
      action: "payment_link.disabled",
      resourceType: "payment_link",
      resourceId: id,
      metadata: {},
    });

    sendData(res, { id, status: "disabled" });
  });

  return router;
}
