import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireStore } from "../app.js";
import type { DataStore } from "../data/types.js";
import {
  getCache,
  invalidateAllFinancialCaches,
  invalidateFinancialCaches,
} from "../cache/index.js";
import {
  CACHE_TTL_SECONDS,
  cacheFingerprint,
  cacheKeys,
} from "../cache/keys.js";
import { ApiError } from "../errors.js";
import { parseBody, parseParams, parseQuery } from "../middleware/validate.js";
import { normalizeRefundStatus } from "../payments/refund-status.js";
import { sendData } from "../response.js";
import {
  adminAuditQuerySchema,
  adminPaymentLinkQuerySchema,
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

/**
 * Resolve display identity for cross-merchant admin records. The backend is
 * the only place allowed to read all profiles, so owner names are attached to
 * admin responses here instead of exposing a profile-list endpoint.
 */
async function ownerDirectory(store: DataStore, ownerIds: string[]) {
  const profiles = await store.profilesByIds(ownerIds);
  return (ownerId: string) => {
    const profile = profiles[ownerId];
    return {
      ownerId,
      ownerName: profile?.fullName || profile?.businessName || "Unknown merchant",
      ownerEmail: profile?.email || "",
    };
  };
}

export function adminRouter(services: AppServices, requireAdmin: RequestHandler) {
  const router = Router();
  router.use(requireAdmin);

  /** Lightweight identity check for the admin console layout. */
  router.get("/session", (req, res) => {
    const auth = requireAuthUser(req);
    sendData(res, {
      userId: auth.userId,
      email: auth.email,
      role: auth.role,
    });
  });

  router.get("/overview", async (_req, res) => {
    const store = requireStore(services);
    const cache = getCache();
    const overview = await cache.getOrLoad(
      cacheKeys.adminOverview(services.config.defaultCurrency),
      CACHE_TTL_SECONDS.adminSummary,
      () => store.adminOverview(services.config.defaultCurrency),
    );
    sendData(res, {
      ...overview,
      provider: {
        name: services.provider.name,
        configured: services.provider.configured,
      },
    });
  });

  router.get("/finance-summary", async (_req, res) => {
    const store = requireStore(services);
    const cache = getCache();
    const summary = await cache.getOrLoad(
      cacheKeys.adminFinanceSummary(services.config.defaultCurrency),
      CACHE_TTL_SECONDS.adminSummary,
      () => store.adminFinancialSummary(services.config.defaultCurrency),
    );
    if (!summary) {
      throw ApiError.unavailable(
        "Financial totals are unavailable until the admin aggregates migration is applied.",
      );
    }
    sendData(res, summary);
  });

  router.get("/users", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListUsers(options);
    const totals = await store.adminMerchantTotals(
      result.items.map((item) => item.id),
    );

    sendData(
      res,
      result.items.map((item) => ({ ...item, totals: totals[item.id] ?? null })),
      200,
      {
        limit: options.limit,
        offset: options.offset,
        total: result.total,
      },
    );
  });

  router.get("/users/:id", async (req, res) => {
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const user = await store.adminGetUser(id);
    if (!user) throw ApiError.notFound("Merchant not found.");

    const [totals, links, transactions, payouts, activity] = await Promise.all([
      store.adminMerchantTotals([id]),
      store.listPaymentLinks(id, { limit: 5, offset: 0 }),
      store.listTransactions(id, { limit: 5, offset: 0 }),
      store.listPayouts(id, { limit: 5, offset: 0 }),
      store.adminListAuditLogs({ limit: 8, offset: 0, actorId: id }),
    ]);

    sendData(res, {
      merchant: { ...user, totals: totals[id] ?? null },
      recentPaymentLinks: links.items,
      recentTransactions: transactions.items,
      recentPayouts: payouts.items,
      recentActivity: activity.items,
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
    const owners = await ownerDirectory(
      store,
      result.items.map((item) => item.ownerId),
    );

    sendData(
      res,
      result.items.map((item) => {
        const collected = [
          "successful",
          "partially_refunded",
          "refunded",
        ].includes(item.status);
        return {
          ...item,
          ...owners(item.ownerId),
          merchantAmountMinor:
            collected && item.commissionMinor !== null
              ? Math.max(item.amountMinor - item.commissionMinor, 0)
              : null,
        };
      }),
      200,
      {
        limit: options.limit,
        offset: options.offset,
        total: result.total,
      },
    );
  });

  router.get("/payment-links", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, adminPaymentLinkQuerySchema);
    const cache = getCache();
    const result = await cache.getOrLoad(
      cacheKeys.adminPaymentLinks(cacheFingerprint(options)),
      CACHE_TTL_SECONDS.adminList,
      () => store.adminListPaymentLinks(options),
    );
    const owners = await ownerDirectory(
      store,
      result.items.map((item) => item.ownerId),
    );
    const stats = await store.adminPaymentLinkStats(
      result.items.map((item) => item.id),
    );

    sendData(
      res,
      result.items.map((item) => ({
        ...item,
        ...owners(item.ownerId),
        stats: stats[item.id] ?? null,
      })),
      200,
      {
        limit: options.limit,
        offset: options.offset,
        total: result.total,
      },
    );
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
    const owners = await ownerDirectory(
      store,
      result.items.map((item) => item.ownerId),
    );

    sendData(
      res,
      result.items.map((item) => ({
        ...item,
        ...owners(item.ownerId),
      })),
      200,
      {
        limit: options.limit,
        offset: options.offset,
        total: result.total,
      },
    );
  });

  router.get("/settlements/summary", async (_req, res) => {
    const store = requireStore(services);
    const cache = getCache();
    const totals = await cache.getOrLoad(
      cacheKeys.adminPayoutSummary(services.config.defaultCurrency),
      CACHE_TTL_SECONDS.adminSummary,
      () => store.adminPayoutSummary(services.config.defaultCurrency),
    );
    sendData(res, {
      currency: services.config.defaultCurrency,
      totals,
    });
  });

  router.get("/settlements", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const ownerIds = options.search
      ? await store.searchProfileIds(options.search)
      : undefined;
    const cache = getCache();
    const result = await cache.getOrLoad(
      cacheKeys.adminPayouts(
        cacheFingerprint({ ...options, ownerIds: ownerIds ?? null }),
      ),
      CACHE_TTL_SECONDS.adminList,
      () => store.adminListPayouts({ ...options, ownerIds }),
    );
    const owners = await ownerDirectory(
      store,
      result.items.map((item) => item.ownerId),
    );

    // Show the destination recorded with the payout; never today's account.
    sendData(
      res,
      result.items.map((item) => ({
        ...item,
        ...owners(item.ownerId),
        bankName: item.destinationBankName ?? null,
        bankAccountNumber: item.destinationAccountNumber ?? null,
        accountName: item.destinationAccountName ?? null,
        destinationRecorded: Boolean(
          item.destinationBankName || item.destinationAccountNumber,
        ),
      })),
      200,
      {
        limit: options.limit,
        offset: options.offset,
        total: result.total,
      },
    );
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
   * Force settlement reconciliation for one merchant (or a bounded batch).
   * Reads the provider's settlement records and updates existing payout
   * rows only; it never initiates a transfer.
   */
  router.post("/settlements/reconcile", async (req, res) => {
    if (!services.payoutSettlementService) {
      throw ApiError.unavailable(
        "Settlement reconciliation is not configured.",
      );
    }
    const body = parseBody(
      req,
      z.object({ ownerId: uuidSchema.optional() }),
    );
    const result = body.ownerId
      ? await services.payoutSettlementService.reconcileMerchant(body.ownerId)
      : await services.payoutSettlementService.reconcile(20);
    const store = requireStore(services);
    await store.audit({
      ...auditActor(req),
      action: "admin.settlements.reconciled",
      resourceType: "payout",
      resourceId: body.ownerId ?? null,
      metadata: { ownerScoped: Boolean(body.ownerId) },
    });
    sendData(res, result);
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
    const store = requireStore(services);
    await store.audit({
      ...auditActor(req),
      action: "admin.payment.reconciled",
      resourceType: "payment",
      resourceId: reference,
      metadata: { reference, status: result.status },
    });
    sendData(res, result);
  });

  router.get("/refunds", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListRefunds(options);
    const owners = await ownerDirectory(
      store,
      result.items.map((item) => item.ownerId),
    );

    sendData(
      res,
      result.items.map((item) => ({ ...item, ...owners(item.ownerId) })),
      200,
      {
        limit: options.limit,
        offset: options.offset,
        total: result.total,
      },
    );
  });

  /**
   * Reconcile pending refunds against the provider and backfill ledger rows.
   * Side-effecting work is kept out of GET /refunds.
   */
  router.post("/refunds/reconcile", async (req, res) => {
    const store = requireStore(services);
    const body = parseBody(
      req,
      z.object({
        limit: z.coerce.number().int().min(1).max(100).default(50),
        offset: z.coerce.number().int().min(0).default(0),
      }),
    );
    const result = await store.adminListRefunds(body);
    let updated = 0;
    let ledgerRepairs = 0;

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
            updated += 1;
            if (normalized === "succeeded") {
              await services.paymentService?.applySucceededRefunds(refund.paymentId);
              ledgerRepairs += 1;
            }
          }
        } catch (error) {
          services.logger.warn(
            { err: error, refundId: refund.id },
            "Refund reconciliation failed; next refresh retries",
          );
        }
      }
    }

    const succeededPayments = new Set(
      result.items
        .filter((refund) => refund.status === "succeeded")
        .map((refund) => refund.paymentId),
    );
    for (const paymentId of succeededPayments) {
      try {
        await services.paymentService?.applySucceededRefunds(paymentId);
        ledgerRepairs += 1;
      } catch (error) {
        services.logger.warn(
          { err: error, paymentId },
          "Refund ledger reconciliation failed; next refresh retries",
        );
      }
    }

    await store.audit({
      ...auditActor(req),
      action: "admin.refunds.reconciled",
      resourceType: "refund",
      resourceId: null,
      metadata: { scanned: result.items.length, updated, ledgerRepairs },
    });

    sendData(res, { scanned: result.items.length, updated, ledgerRepairs });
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

    await store.audit({
      ...auditActor(req),
      action: "admin.refund.requested",
      resourceType: "payment",
      resourceId: payment.id,
      metadata: { reference: payment.reference, amountMinor: body.amountMinor, currency: payment.currency },
    });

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

    // Re-check the cap after insertion to reduce concurrent over-refund risk.
    const totalAfterInsert = await store.sumRefundsForPayment(payment.id);
    if (totalAfterInsert > refundableAmountMinor) {
      await store.adminUpdateRefund(refundId, { status: "failed" }).catch(() => undefined);
      await store.audit({
        ...auditActor(req),
        action: "admin.refund.rejected",
        resourceType: "refund",
        resourceId: refundId,
        metadata: { reason: "cap_exceeded_after_insert", paymentId: payment.id },
      });
      throw ApiError.validation(
        "Refund amount exceeds the refundable amount remaining for this payment.",
      );
    }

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
      await store.audit({
        ...auditActor(req),
        action: "admin.refund.failed",
        resourceType: "refund",
        resourceId: refundId,
        metadata: { paymentId: payment.id, reason: "provider_call_failed" },
      }).catch(() => undefined);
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

    await invalidateFinancialCaches(payment.ownerId);
    sendData(res, { id: refundId, providerStatus: normalizedStatus }, 201);
  });

  router.get("/disputes", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.adminListDisputes(options);
    const owners = await ownerDirectory(
      store,
      result.items.map((item) => item.ownerId),
    );

    sendData(
      res,
      result.items.map((item) => ({ ...item, ...owners(item.ownerId) })),
      200,
      {
        limit: options.limit,
        offset: options.offset,
        total: result.total,
      },
    );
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

    await invalidateAllFinancialCaches();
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
    const options = parseQuery(req, adminAuditQuerySchema);
    const result = await store.adminListAuditLogs(options);
    const actors = await store.profilesByIds(
      result.items
        .map((item) => item.actorId)
        .filter((id): id is string => Boolean(id)),
    );

    sendData(
      res,
      result.items.map((item) => ({
        ...item,
        actorName: item.actorId ? actors[item.actorId]?.fullName ?? null : null,
        actorEmail: item.actorId ? actors[item.actorId]?.email ?? null : null,
      })),
      200,
      {
        limit: options.limit,
        offset: options.offset,
        total: result.total,
      },
    );
  });

  /** Administrator notifications (confirmed settlements, platform events). */
  router.get("/notifications", async (req, res) => {
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const [result, unreadCount] = await Promise.all([
      store.listAdminNotifications({
        limit: options.limit,
        offset: options.offset,
        unreadOnly: options.status === "unread",
      }),
      store.adminNotificationUnreadCount(),
    ]);

    sendData(
      res,
      { items: result.items, total: result.total, unreadCount },
      200,
      {
        limit: options.limit,
        offset: options.offset,
        total: result.total,
      },
    );
  });

  router.get("/notifications/unread-count", async (_req, res) => {
    const store = requireStore(services);
    sendData(res, {
      unreadCount: await store.adminNotificationUnreadCount(),
    });
  });

  router.post("/notifications/read-all", async (_req, res) => {
    const store = requireStore(services);
    const updated = await store.markAllAdminNotificationsRead();
    sendData(res, { updated });
  });

  router.post("/notifications/:id/read", async (req, res) => {
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const read = await store.markAdminNotificationRead(id);
    sendData(res, { read });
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

    await invalidateFinancialCaches();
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
