import { Router, type RequestHandler } from "express";
import type { AppServices } from "../app.js";
import { requireAuthUser, requireStore } from "../app.js";
import { ApiError } from "../errors.js";
import { parseQuery } from "../middleware/validate.js";
import { sendData } from "../response.js";
import { reportQuerySchema } from "./schemas.js";

function csvCell(value: string | number): string {
  const raw = String(value);
  // Prevent spreadsheet formula injection in exported customer data.
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function reportsRouter(
  services: AppServices,
  authenticate: RequestHandler,
) {
  const router = Router();
  router.use(authenticate);

  async function resolveRange(
    req: Parameters<typeof requireAuthUser>[0],
    requestedCurrency?: string,
  ) {
    const store = requireStore(services);
    const auth = requireAuthUser(req);
    const query = parseQuery(req, reportQuerySchema);
    const from = new Date(query.from);
    const to = new Date(query.to);

    if (from.getTime() > to.getTime()) {
      throw ApiError.validation("`from` must be before `to`.");
    }

    const [settings, primaryPaymentCurrency] = await Promise.all([
      store.getAccountSettings(auth.userId),
      store.getPrimaryPaymentCurrency(auth.userId),
    ]);
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      currency:
        requestedCurrency ||
        query.currency ||
        // The merchant's real collection currency, not a USD default.
        primaryPaymentCurrency ||
        settings.payoutCurrency ||
        services.config.defaultCurrency,
    };
  }

  router.get("/summary", async (req, res) => {
    const store = requireStore(services);
    const auth = requireAuthUser(req);
    const range = await resolveRange(req);
    const summary = await store.getReportSummary(auth.userId, range);
    // Merchant-facing response: SHONAX's private commission is stripped.
    // The settlement preview (admin) reads the full summary from the store.
    const { commissionMinor: _internalCommission, ...merchantSummary } = summary;
    sendData(res, merchantSummary);
  });

  router.get("/export.csv", async (req, res) => {
    const store = requireStore(services);
    const auth = requireAuthUser(req);
    const range = await resolveRange(req);

    const rows: string[] = [
      [
        "reference",
        "created_at",
        "customer",
        "description",
        // The merchant's actual allocation, not the gross customer payment.
        "merchant_amount_minor",
        "currency",
        "status",
      ]
        .map(csvCell)
        .join(","),
    ];

    const pageSize = 100;
    const maxRows = 10_000;

    for (let offset = 0; offset < maxRows; offset += pageSize) {
      const page = await store.listTransactions(auth.userId, {
        limit: pageSize,
        offset,
        status: "successful",
        from: range.from,
        to: range.to,
      });

      for (const transaction of page.items) {
        rows.push(
          [
            transaction.reference,
            transaction.createdAt,
            transaction.customerName,
            transaction.description,
            transaction.merchantAmountMinor ?? transaction.amountMinor,
            transaction.currency,
            transaction.status,
          ]
            .map(csvCell)
            .join(","),
        );
      }

      if (page.items.length < pageSize || offset + pageSize >= page.total) break;
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="shonax-transactions-${range.from.slice(0, 10)}-${range.to.slice(0, 10)}.csv"`,
    );
    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).send(`\uFEFF${rows.join("\r\n")}\r\n`);
  });

  return router;
}
