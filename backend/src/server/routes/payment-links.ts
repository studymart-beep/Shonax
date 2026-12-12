import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { PaymentLinkWithStats } from "../../contracts/index.js";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireStore } from "../app.js";
import { ApiError } from "../errors.js";
import { parseBody, parseParams, parseQuery } from "../middleware/validate.js";
import { isSupportedCurrency } from "../payments/currency-service.js";
import { generatePaymentLinkCode } from "../payments/references.js";
import { sendData } from "../response.js";
import {
  paginationSchema,
  paymentLinkCreateSchema,
  paymentLinkUpdateSchema,
  uuidSchema,
} from "./schemas.js";

const idParamsSchema = z.object({ id: uuidSchema });

function assertSupportedCurrency(currency: string): void {
  if (!isSupportedCurrency(currency)) {
    throw new ApiError(
      400,
      "currency_unsupported",
      `${currency} is not a supported pricing currency.`,
    );
  }
}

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
    const stats = await store.listPaymentLinkStats(
      auth.userId,
      result.items.map((link) => link.id),
    );

    const items: PaymentLinkWithStats[] = result.items.map((link) => ({
      ...link,
      stats: stats[link.id] ?? {
        paymentLinkId: link.id,
        successfulPayments: 0,
        pendingPayments: 0,
        failedPayments: 0,
        collected: [],
        lastPaymentAt: null,
      },
    }));

    sendData(res, items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.post("/", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const body = parseBody(req, paymentLinkCreateSchema);
    assertSupportedCurrency(body.currency);

    const link = await store.createPaymentLink(auth.userId, {
      code: generatePaymentLinkCode(),
      title: body.title,
      description: body.description ?? null,
      imageUrl: body.imageUrl ?? null,
      amountMinor: body.amountMinor,
      currency: body.currency,
      status: body.status,
      customFields: body.customFields,
      collectName: body.collectName,
      collectEmail: body.collectEmail,
      collectPhone: body.collectPhone,
      expiresAt: body.expiresAt ?? null,
    });

    await store.audit({
      ...auditActor(req),
      action: "payment_link.created",
      resourceType: "payment_link",
      resourceId: link.id,
      metadata: {
        currency: link.currency,
        amountMinor: link.amountMinor,
        expiresAt: link.expiresAt,
      },
    });

    sendData(res, link, 201);
  });

  router.get("/:id/stats", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const link = await store.getPaymentLink(auth.userId, id);
    if (!link) throw ApiError.notFound("Payment link not found.");

    const stats = await store.getPaymentLinkStats(auth.userId, id);
    sendData(res, {
      ...(stats ?? {
        paymentLinkId: id,
        successfulPayments: 0,
        pendingPayments: 0,
        failedPayments: 0,
        collected: [],
        lastPaymentAt: null,
      }),
      status: link.status,
      expiresAt: link.expiresAt,
    });
  });

  router.get("/:id/payments", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const link = await store.getPaymentLink(auth.userId, id);
    if (!link) throw ApiError.notFound("Payment link not found.");

    const options = parseQuery(req, paginationSchema);
    const result = await store.listPaymentLinkPayments(auth.userId, id, options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.get("/:id/audit", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const link = await store.getPaymentLink(auth.userId, id);
    if (!link) throw ApiError.notFound("Payment link not found.");

    const entries = await store.listPaymentLinkAudit(auth.userId, id, 25);
    sendData(res, entries);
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
    const current = await store.getPaymentLink(auth.userId, id);
    if (!current) throw ApiError.notFound("Payment link not found.");

    if (body.currency !== undefined) assertSupportedCurrency(body.currency);

    const amountOrCurrencyChanged =
      (body.amountMinor !== undefined && body.amountMinor !== current.amountMinor) ||
      (body.currency !== undefined && body.currency !== current.currency);

    if (amountOrCurrencyChanged && !body.confirmHistoricalImpact) {
      const stats = await store.getPaymentLinkStats(auth.userId, id);
      if (stats && stats.successfulPayments > 0) {
        throw ApiError.conflict(
          "This link already has verified payments. Confirm that changing the amount or currency should only affect future payments before saving.",
          { successfulPayments: stats.successfulPayments },
        );
      }
    }

    const { confirmHistoricalImpact: _confirm, ...patch } = body;
    const link = await store.updatePaymentLink(auth.userId, id, patch);
    if (!link) throw ApiError.notFound("Payment link not found.");

    await store.audit({
      ...auditActor(req),
      action: "payment_link.updated",
      resourceType: "payment_link",
      resourceId: link.id,
      metadata: {
        fields: Object.keys(patch),
        before: {
          amountMinor: current.amountMinor,
          currency: current.currency,
          status: current.status,
          expiresAt: current.expiresAt,
        },
        after: {
          amountMinor: link.amountMinor,
          currency: link.currency,
          status: link.status,
          expiresAt: link.expiresAt,
        },
      },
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
