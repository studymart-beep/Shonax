import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { PaymentLinkWithStats, PaymentStatus, PaymentLinkOverview } from "../../contracts/index.js";
import { PAYMENT_REPORT_TRANSACTION_COLUMNS } from "../../contracts/index.js";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireCheckoutStorage, requireStore } from "../app.js";
import {
  getCache,
  invalidateMerchantCache,
} from "../cache/index.js";
import {
  CACHE_TTL_SECONDS,
  cacheFingerprint,
  cacheKeys,
} from "../cache/keys.js";
import { ApiError } from "../errors.js";
import { parseBody, parseParams, parseQuery } from "../middleware/validate.js";
import { assertPlatformCurrency } from "../payments/platform-currency.js";
import { generatePaymentLinkCode } from "../payments/references.js";
import { sendData } from "../response.js";
import {
  buildCustomerFieldCatalog,
  buildPaymentReport,
} from "../reports/payment-link-report.js";
import { renderPaymentReportPdf } from "../reports/payment-link-report-pdf.js";
import { renderPaymentReportXlsx } from "../reports/payment-link-report-xlsx.js";
import {
  paginationSchema,
  paymentLinkCreateSchema,
  paymentLinkUpdateSchema,
  paymentReportExportSchema,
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
  // SHONAX is NGN-only. This also rejects historical foreign currencies for
  // any *new* link while leaving existing records untouched.
  assertPlatformCurrency(currency, {
    field: "currency",
    action: "payment link pricing",
  });
}

function assertCanActivate(link: { expiresAt: string | null }) {
  if (link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()) {
    throw ApiError.conflict(
      "This link has expired. Change the expiry date or set it to never expire before reopening.",
    );
  }
}

const REPORT_BATCH_SIZE = 500;
const MAX_REPORT_ROWS = 50_000;

function reportSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "payment-link"
  );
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

    const cache = getCache();
    const payload = await cache.getOrLoad(
      cacheKeys.merchantLinks(auth.userId, cacheFingerprint(options)),
      CACHE_TTL_SECONDS.merchantLinks,
      async () => {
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

        return { items, total: result.total };
      },
    );

    sendData(res, payload.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: payload.total,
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

    await invalidateMerchantCache(auth.userId);
    sendData(res, link, 201);
  });

  router.get("/summary", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const summary = await store.getPaymentLinksSummary(auth.userId);
    sendData(res, summary);
  });

  router.post("/:id/export", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const input = parseBody(req, paymentReportExportSchema);

    const link = await store.getPaymentLink(auth.userId, id);
    if (!link) throw ApiError.notFound("Payment link not found.");

    if (input.customerFields.length === 0 && input.transactionColumns.length === 0) {
      throw new ApiError(400, "no_fields", "Select at least one report column.");
    }

    const monetary = new Set(["amount", "refundedAmount", "netAmount"]);
    if (
      input.transactionColumns.some((column) => monetary.has(column)) &&
      !input.transactionColumns.includes("currency")
    ) {
      throw ApiError.badRequest(
        "Include the Currency column when exporting monetary amounts.",
      );
    }

    // Retrieve every matching payment in bounded batches. The total comes from
    // the database, so a >1,000-row export cannot silently truncate.
    const payments = [];
    let offset = 0;
    let total = Number.POSITIVE_INFINITY;
    while (offset < total) {
      const batch = await store.listPaymentLinkExportPayments(auth.userId, id, {
        statuses: input.statuses as PaymentStatus[],
        limit: REPORT_BATCH_SIZE,
        offset,
      });
      total = batch.total;
      payments.push(...batch.items);
      if (batch.items.length === 0) break;
      offset += batch.items.length;
      if (payments.length > MAX_REPORT_ROWS) {
        throw new ApiError(
          413,
          "payload_too_large",
          `This report would contain more than ${MAX_REPORT_ROWS.toLocaleString()} payments. Narrow the statuses or contact support for a bulk export.`,
        );
      }
    }

    if (payments.length === 0) {
      throw new ApiError(
        400,
        "no_records",
        "No payments match the selected statuses for this link.",
      );
    }

    const submissions = [];
    for (let index = 0; index < payments.length; index += REPORT_BATCH_SIZE) {
      const paymentIds = payments
        .slice(index, index + REPORT_BATCH_SIZE)
        .map((payment) => payment.id);
      submissions.push(
        ...(await store.listCheckoutSubmissionSnapshots(
          auth.userId,
          id,
          paymentIds,
        )),
      );
    }

    const catalog = buildCustomerFieldCatalog(link, submissions);
    const knownCustomerFields = new Set(catalog.map((field) => field.id));
    if (input.customerFields.some((fieldId) => !knownCustomerFields.has(fieldId))) {
      throw ApiError.badRequest(
        "One or more selected customer fields are not collected by this payment link.",
      );
    }

    const knownTransactionColumns = new Set(
      PAYMENT_REPORT_TRANSACTION_COLUMNS.map((column) => column.id),
    );
    if (
      input.transactionColumns.some(
        (columnId) => !knownTransactionColumns.has(columnId as never),
      )
    ) {
      throw ApiError.badRequest("One or more transaction columns are not supported.");
    }

    const hasCustomCustomerField = input.customerFields.some((fieldId) =>
      fieldId.startsWith("custom."),
    );
    if (hasCustomCustomerField && submissions.length === 0) {
      throw new ApiError(
        400,
        "no_records",
        "This link has no customer submissions, so custom customer fields cannot be exported. Deselect them or choose another link.",
      );
    }

    const report = buildPaymentReport({
      link,
      payments,
      submissions,
      statuses: input.statuses as PaymentStatus[],
      customerFieldIds: input.customerFields,
      transactionColumnIds: input.transactionColumns,
    });

    let file: Buffer;
    let contentType: string;
    let extension: string;
    try {
      if (input.format === "pdf") {
        file = renderPaymentReportPdf(report);
        contentType = "application/pdf";
        extension = "pdf";
      } else {
        file = renderPaymentReportXlsx(report);
        contentType =
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        extension = "xlsx";
      }
    } catch {
      throw new ApiError(
        500,
        "export_failed",
        "The report could not be generated. Nothing was downloaded.",
      );
    }

    const filename = `shonax-${reportSlug(link.title)}-${report.generatedAt
      .toISOString()
      .slice(0, 10)}.${extension}`;

    await store.audit({
      ...auditActor(req),
      action: "payment_link.report_exported",
      resourceType: "payment_link",
      resourceId: id,
      metadata: {
        format: input.format,
        statuses: input.statuses,
        customerFields: input.customerFields,
        transactionColumns: input.transactionColumns,
        recordCount: report.rows.length,
      },
    });

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(file);
  });

  router.get("/:id/overview", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);

    // One ownership check for the link, then every panel the details page
    // needs is read concurrently. Without this endpoint the page issued five
    // separate authenticated requests (and five token verifications).
    const link = await store.getPaymentLink(auth.userId, id);
    if (!link) throw ApiError.notFound("Payment link not found.");

    const [stats, payments, audit, submissions] = await Promise.all([
      store.getPaymentLinkStats(auth.userId, id),
      store.listPaymentLinkPayments(auth.userId, id, { limit: 50, offset: 0 }),
      store.listPaymentLinkAudit(auth.userId, id, 25),
      store.listPaymentLinkSubmissions(auth.userId, id, 50),
    ]);

    const overview: PaymentLinkOverview = {
      link,
      stats: stats ?? {
        paymentLinkId: id,
        successfulPayments: 0,
        pendingPayments: 0,
        failedPayments: 0,
        collected: [],
        lastPaymentAt: null,
      },
      payments: payments.items,
      paymentsTotal: payments.total,
      audit,
      submissions,
    };

    sendData(res, overview);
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

    if (body.currency !== undefined && body.currency !== current.currency) {
      // An existing link's currency is never rewritten: that would relabel
      // its history. New links are Naira-only (enforced on creation).
      throw new ApiError(
        409,
        "currency_locked",
        "The pricing currency of an existing payment link cannot be changed. Create a new link instead.",
      );
    }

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

    await invalidateMerchantCache(auth.userId);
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
    await invalidateMerchantCache(auth.userId);
    sendData(res, link);
  });

  // Original public behaviour: DELETE deactivates the link. It never removes
  // payments, submissions or uploaded files.
  router.delete("/:id", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const current = await store.getPaymentLink(auth.userId, id);
    if (!current) throw ApiError.notFound("Payment link not found.");

    const link = await store.updatePaymentLink(auth.userId, id, {
      status: "disabled",
    });
    if (!link) throw ApiError.notFound("Payment link not found.");

    await store.audit({
      ...auditActor(req),
      action: "payment_link.disabled",
      resourceType: "payment_link",
      resourceId: link.id,
      metadata: { previousStatus: current.status },
    });

    await notifyLinkActivity(services, auth.userId, link, "disabled");
    await invalidateMerchantCache(auth.userId);
    sendData(res, { id, status: "disabled" });
  });

  // Explicit, separate permanent deletion. Protected by payment retention and
  // by storage cleanup that must succeed before the row is removed.
  router.delete("/:id/permanent", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const current = await store.getPaymentLink(auth.userId, id);
    if (!current) throw ApiError.notFound("Payment link not found.");

    // Checkout submissions cascade when a link row is removed, so links with
    // any payment history (in any status, including refunds/disputes) are
    // never hard-deleted. Merchants can deactivate them instead.
    const payments = await store.listPaymentLinkPayments(auth.userId, id, {
      limit: 1,
      offset: 0,
    });
    if (payments.total > 0) {
      throw ApiError.conflict(
        "This payment link has payment records and cannot be deleted. Deactivate it instead so financial records are kept.",
      );
    }

    // Only objects owned by this merchant and this link are ever selected.
    const uploads = await store.listCheckoutUploadsForLink(auth.userId, id);
    if (uploads.length > 0) {
      const storage = requireCheckoutStorage(services);
      try {
        await storage.remove(uploads.map((upload) => upload.storagePath));
      } catch {
        throw new ApiError(
          502,
          "storage_cleanup_failed",
          "The uploaded files for this link could not be removed, so the link was not deleted. Nothing was changed; please try again.",
        );
      }
    }

    const removed = await store.removePaymentLink(auth.userId, id);
    if (!removed) throw ApiError.notFound("Payment link not found.");

    await store.audit({
      ...auditActor(req),
      action: "payment_link.deleted",
      resourceType: "payment_link",
      resourceId: id,
      metadata: {
        title: current.title,
        code: current.code,
        amountMinor: current.amountMinor,
        currency: current.currency,
        storageObjectsRemoved: uploads.length,
      },
    });

    await invalidateMerchantCache(auth.userId);
    sendData(res, {
      id,
      deleted: true,
      storageObjectsRemoved: uploads.length,
    });
  });

  return router;
}
