import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireStore } from "../app.js";
import { ApiError } from "../errors.js";
import { parseBody, parseParams, parseQuery } from "../middleware/validate.js";
import { sendData } from "../response.js";
import {
  adminUserUpdateSchema,
  disputeUpdateSchema,
  paginationSchema,
  platformSettingsSchema,
  refundCreateSchema,
  settlementQuerySchema,
  uuidSchema,
} from "./schemas.js";

const idParamsSchema = z.object({ id: uuidSchema });
const ownerParamsSchema = z.object({ ownerId: uuidSchema });

export function adminRouter(services: AppServices, requireAdmin: RequestHandler) {
  const router = Router();
  router.use(requireAdmin);

  router.get("/overview", async (_req, res) => {
    const store = requireStore(services);
    const overview = await store.adminOverview(services.config.defaultCurrency);
    sendData(res, {
      ...overview,
      provider: {
        name: services.provider.name,
        configured: services.provider.configured,
      },
    });
  });

  router.get("/users", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListUsers(options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.patch("/users/:id", async (req, res) => {
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const body = parseBody(req, adminUserUpdateSchema);
    await store.adminUpdateUser(id, body);

    await store.audit({
      ...auditActor(req),
      action: "admin.user.updated",
      resourceType: "profile",
      resourceId: id,
      metadata: { fields: Object.keys(body) },
    });

    sendData(res, { id, updated: true });
  });

  router.get("/transactions", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListTransactions(options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.get("/provider-events", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListProviderEvents(options);
    sendData(
      res,
      {
        provider: {
          name: services.provider.name,
          configured: services.provider.configured,
        },
        events: result.items,
      },
      200,
      { limit: options.limit, offset: options.offset, total: result.total },
    );
  });

  router.get("/commissions", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListCommissions(options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.get("/settlements", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListPayouts(options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.get("/settlements/preview", async (req, res) => {
    if (!services.settlementService) {
      throw ApiError.unavailable("Settlement calculation is not configured.");
    }
    const query = parseQuery(req, settlementQuerySchema);
    const preview = await services.settlementService.preview(
      query.ownerId,
      query.from,
      query.to,
      query.currency ?? services.config.defaultCurrency,
    );
    sendData(res, preview);
  });

  router.get("/refunds", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListRefunds(options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.post("/refunds", async (req, res) => {
    const store = requireStore(services);
    const auth = requireAuthUser(req);
    const body = parseBody(req, refundCreateSchema);

    if (!services.provider.configured) {
      throw ApiError.providerUnconfigured(
        "Refunds require a configured payment provider.",
      );
    }

    const payment = await store.getPaymentByReference(body.reference);
    if (!payment) throw ApiError.notFound("Payment not found.");
    if (!payment.providerPaymentId) {
      throw ApiError.conflict("This payment has no provider reference to refund.");
    }
    if (!["successful", "partially_refunded"].includes(payment.status)) {
      throw ApiError.conflict("Only a successfully verified payment can be refunded.");
    }
    if (body.amountMinor > payment.amountMinor) {
      throw ApiError.validation("Refund amount exceeds the payment amount.");
    }

    const result = await services.provider.refund({
      providerPaymentId: payment.providerPaymentId,
      amountMinor: body.amountMinor,
      currency: payment.currency,
      reason: body.reason ?? null,
    });

    const refundId = await store.adminCreateRefund({
      paymentId: payment.id,
      ownerId: payment.ownerId,
      amountMinor: body.amountMinor,
      currency: payment.currency,
      reason: body.reason ?? null,
      actorId: auth.userId,
      providerRefundId: result.providerRefundId,
      status: result.status,
    });

    await store.audit({
      ...auditActor(req),
      action: "admin.refund.created",
      resourceType: "refund",
      resourceId: refundId,
      metadata: { paymentId: payment.id, amountMinor: body.amountMinor },
    });

    sendData(res, { id: refundId, providerStatus: result.status }, 201);
  });

  router.get("/disputes", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListDisputes(options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.patch("/disputes/:id", async (req, res) => {
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const body = parseBody(req, disputeUpdateSchema);
    await store.adminUpdateDispute(id, body.status);

    await store.audit({
      ...auditActor(req),
      action: "admin.dispute.updated",
      resourceType: "dispute",
      resourceId: id,
      metadata: { status: body.status },
    });

    sendData(res, { id, status: body.status });
  });

  router.get("/compliance", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListCompliance(options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.get("/audit-logs", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListAuditLogs(options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.get("/settings", async (_req, res) => {
    const store = requireStore(services);
    sendData(res, await store.adminGetPlatformSettings());
  });

  router.patch("/settings", async (req, res) => {
    const store = requireStore(services);
    const body = parseBody(req, platformSettingsSchema);
    const settings = await store.adminUpdatePlatformSettings(body);

    await store.audit({
      ...auditActor(req),
      action: "admin.settings.updated",
      resourceType: "platform_settings",
      resourceId: "1",
      metadata: { fields: Object.keys(body) },
    });

    sendData(res, settings);
  });

  router.get("/settlements/:ownerId/balance", async (req, res) => {
    if (!services.settlementService) {
      throw ApiError.unavailable("Settlement calculation is not configured.");
    }
    const store = requireStore(services);
    const { ownerId } = parseParams(req, ownerParamsSchema);
    const settings = await store.getAccountSettings(ownerId);
    const to = new Date();
    const from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    const preview = await services.settlementService.preview(
      ownerId,
      from.toISOString(),
      to.toISOString(),
      settings.payoutCurrency || services.config.defaultCurrency,
    );
    sendData(res, preview);
  });

  return router;
}
