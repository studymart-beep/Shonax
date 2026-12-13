import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { PaymentLinkWithStats } from "../../contracts/index.js";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireCheckoutStorage, requireStore } from "../app.js";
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

async function notifyLinkActivity(
  services: AppServices,
  ownerId: string,
  link: { id: string; code: string; title: string; status: string },
  action: "created" | "updated" | "disabled",
): Promise<void> {
  if (!services.notificationService) return;
  try {
    await services.notificationService.paymentLinkActivity(ownerId, link, action);
  } catch (error) {
    services.logger.warn(
      { err: error, paymentLinkId: link.id, action },
      "Payment link notification could not be created",
    );
  }
}

function assertSupportedCurrency(currency: string): void {
  if (!isSupportedCurrency(currency)) {
    throw new ApiError(
      400,
      "currency_unsupported",
      `${currency} is not a supported pricing currency.`,
    );
  }
}

function assertCanActivate(link: { expiresAt: string | null }) {
  if (link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()) {
    throw ApiError.conflict(
      "This link has expired. Change the expiry date or set it to never expire before reopening.",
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

    await notifyLinkActivity(services, auth.userId, link, "created");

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


  router.get("/:id/submissions", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const link = await store.getPaymentLink(auth.userId, id);
    if (!link) throw ApiError.notFound("Payment link not found.");
    const submissions = await store.listPaymentLinkSubmissions(auth.userId, id, 50);
    sendData(res, submissions);
  });

  router.get("/:id/files/:fileId/download", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const storage = requireCheckoutStorage(services);
    const { id, fileId } = parseParams(req, z.object({ id: uuidSchema, fileId: uuidSchema }));
    const link = await store.getPaymentLink(auth.userId, id);
    if (!link) throw ApiError.notFound("Payment link not found.");
    const upload = await store.getOwnedCheckoutUpload(auth.userId, id, fileId);
    if (!upload) throw ApiError.notFound("File not found.");
    const url = await storage.createSignedDownloadUrl(upload.storagePath, {
      downloadName: upload.originalName,
      expiresInSeconds: 300,
    });
    res.setHeader("Cache-Control", "no-store");
    sendData(res, { url, fileName: upload.originalName, contentType: upload.contentType, sizeBytes: upload.sizeBytes, expiresInSeconds: 300 });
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

    const effectiveExpiresAt = body.expiresAt !== undefined ? body.expiresAt : current.expiresAt;
    const wantsActive = body.status === "active";
    if (wantsActive) assertCanActivate({ expiresAt: effectiveExpiresAt });

    if (body.expiresAt !== undefined && body.expiresAt !== null && new Date(body.expiresAt).getTime() <= Date.now() && !wantsActive) {
      // Allow saving a past expiry while disabled; the link stays expired/disabled.
    } else if (body.expiresAt !== undefined && body.expiresAt !== null && new Date(body.expiresAt).getTime() <= Date.now() && wantsActive) {
      assertCanActivate({ expiresAt: body.expiresAt });
    }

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

    await notifyLinkActivity(services, auth.userId, link, "updated");

    sendData(res, link);
  });


  router.post("/:id/reopen", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const body = parseBody(req, z.object({
      expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
    }));
    const current = await store.getPaymentLink(auth.userId, id);
    if (!current) throw ApiError.notFound("Payment link not found.");
    const effectiveExpiresAt = body.expiresAt !== undefined ? body.expiresAt : current.expiresAt;
    assertCanActivate({ expiresAt: effectiveExpiresAt });
    const patch: Record<string, unknown> = { status: "active" };
    if (body.expiresAt !== undefined && body.expiresAt !== current.expiresAt) {
      patch.expiresAt = body.expiresAt;
    }
    const link = await store.updatePaymentLink(auth.userId, id, patch as never);
    if (!link) throw ApiError.notFound("Payment link not found.");
    await store.audit({
      ...auditActor(req),
      action: "payment_link.reopened",
      resourceType: "payment_link",
      resourceId: link.id,
      metadata: { expiresAt: link.expiresAt, previousStatus: current.status },
    });
    await notifyLinkActivity(services, auth.userId, link, "updated");
    sendData(res, link);
  });

  router.delete("/:id", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const current = await store.getPaymentLink(auth.userId, id);
    if (!current) throw ApiError.notFound("Payment link not found.");
    const deleted = await store.deletePaymentLink(auth.userId, id);
    if (!deleted) throw ApiError.notFound("Payment link not found.");

    await store.audit({
      ...auditActor(req),
      action: "payment_link.disabled",
      resourceType: "payment_link",
      resourceId: id,
      metadata: {},
    });

    await notifyLinkActivity(
      services,
      auth.userId,
      { ...current, status: "disabled" },
      "disabled",
    );

    sendData(res, { id, status: "disabled" });
  });

  return router;
}
