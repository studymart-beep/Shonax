import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireStore } from "../app.js";
import { ApiError } from "../errors.js";
import { parseBody, parseParams, parseQuery } from "../middleware/validate.js";
import { normalizeRefundStatus } from "../payments/refund-status.js";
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

  /**
   * Re-verify one payment against the provider and reconcile local
   * state from the verified response. Read-only toward the provider;
   * the recovery path for a payment stuck in Pending (e.g. missed
   * webhook). Admin-only via router.use(requireAdmin).
   */
  router.post("/payments/:reference/reconcile", async (req, res) => {
    if (!services.paymentService) {
      throw ApiError.unavailable(
        "Payment reconciliation is temporarily unavailable.",
      );
    }
    const { reference } = parseParams(
      req,
      z.object({ reference: z.string().trim().min(1).max(128) }),
    );
    const result = await services.paymentService.reconcileByReference(reference);
    sendData(res, result);
  });

  router.get("/refunds", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListRefunds(options);

    // Best-effort reconciliation: refresh pending refunds that already
    // have a provider reference so their stored status (and the payment's
    // refunded state) eventually converges without manual intervention.
    // Failures here never fail the list request.
    if (services.provider.getRefundStatus && services.provider.configured) {
      for (const refund of result.items) {
        if (refund.status !== "pending" || !refund.providerRefundId) continue;
        try {
          const current = await services.provider.getRefundStatus(
            refund.providerRefundId,
          );
          const normalized = normalizeRefundStatus(current.status);
          if (normalized !== refund.status) {
            await store.adminUpdateRefund(refund.id, {
              status: normalized,
              providerRefundId: current.providerRefundId || refund.providerRefundId,
              ...(current.reference
                ? { providerRefundReference: current.reference }
                : {}),
            });
            refund.status = normalized;
            if (normalized === "succeeded") {
              await services.paymentService?.applySucceededRefunds(
                refund.paymentId,
              );
            }
          }
        } catch {
          // Leave the stored status untouched; next list refresh retries.
        }
      }
    }

    // Backfill/repair the append-only ledger for already-succeeded refunds.
    // Deterministic keys make this a no-op when everything is recorded.
    const succeededPayments = new Set(
      result.items
        .filter((refund) => refund.status === "succeeded")
        .map((refund) => refund.paymentId),
    );
    for (const paymentId of succeededPayments) {
      try {
        await services.paymentService?.applySucceededRefunds(paymentId);
      } catch (error) {
        services.logger.warn(
          { err: error, paymentId },
          "Refund ledger reconciliation failed; next refresh retries",
        );
      }
    }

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

    // Cumulative cap: prior pending/succeeded refunds count against the
    // amount the customer actually paid, not just this single request. The
    // merchant amount is the fallback when the provider total is unknown.
    const refundableAmountMinor =
      payment.providerChargedMinor ?? payment.amountMinor;
    const alreadyRefunded = await store.sumRefundsForPayment(payment.id);
    if (alreadyRefunded + body.amountMinor > refundableAmountMinor) {
      throw ApiError.validation(
        "Refund amount exceeds the refundable amount remaining for this payment.",
      );
    }

    // Record first (pending), then call the provider. If the process dies
    // between the two, the pending record is reconciled on the next admin
    // list instead of silently losing the refund attempt.
    const refundId = await store.adminCreateRefund({
      paymentId: payment.id,
      ownerId: payment.ownerId,
      amountMinor: body.amountMinor,
      currency: payment.currency,
      reason: body.reason ?? null,
      actorId: auth.userId,
      providerRefundId: null,
      status: "pending",
    });

    // Paystack refund references are 8-64 chars of letters, digits,
    // underscores and hyphens; the row id makes this retry-safe.
    const providerRefundReference = `rf_${refundId.replace(/[^A-Za-z0-9]/g, "").slice(0, 40)}`;
    await store.adminUpdateRefund(refundId, {
      providerRefundReference,
    });

    let result: { providerRefundId: string; status: string; reference?: string | null };
    try {
      result = await services.provider.refund({
        providerPaymentId: payment.providerPaymentId,
        amountMinor: body.amountMinor,
        currency: payment.currency,
        reason: body.reason ?? null,
        reference: providerRefundReference,
      });
    } catch (error) {
      await store.adminUpdateRefund(refundId, { status: "failed" }).catch(() => undefined);
      throw error;
    }

    const normalizedStatus = normalizeRefundStatus(result.status);
    await store.adminUpdateRefund(refundId, {
      providerRefundId: result.providerRefundId || null,
      providerRefundReference: result.reference ?? providerRefundReference,
      status: normalizedStatus,
    });

    if (normalizedStatus === "succeeded") {
      await services.paymentService?.applySucceededRefunds(payment.id);
    }

    await store.audit({
      ...auditActor(req),
      action: "admin.refund.created",
      resourceType: "refund",
      resourceId: refundId,
      metadata: {
        paymentId: payment.id,
        amountMinor: body.amountMinor,
        providerRefundReference,
      },
    });

    sendData(res, { id: refundId, providerStatus: normalizedStatus }, 201);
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
