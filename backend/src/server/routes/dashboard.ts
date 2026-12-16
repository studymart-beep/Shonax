import { Router, type Request, type RequestHandler } from "express";
import type { AppServices } from "../app.js";
import { requireAuthUser, requireStore } from "../app.js";
import { getCache } from "../cache/index.js";
import { CACHE_TTL_SECONDS, cacheKeys } from "../cache/keys.js";
import { parseQuery } from "../middleware/validate.js";
import { sendData } from "../response.js";
import { dashboardQuerySchema } from "./schemas.js";

export function dashboardRouter(
  services: AppServices,
  authenticate: RequestHandler,
) {
  const router = Router();
  router.use(authenticate);

  async function resolveCurrency(
    req: Request,
    requested?: string,
  ): Promise<string> {
    if (requested) return requested;
    const store = requireStore(services);
    const userId = requireAuthUser(req).userId;
    const [settings, primaryPaymentCurrency] = await Promise.all([
      store.getAccountSettings(userId),
      store.getPrimaryPaymentCurrency(userId),
    ]);
    // Label aggregates in the currency the merchant actually collects.
    // A payout-currency default of USD must not turn naira figures into $.
    return (
      primaryPaymentCurrency ||
      settings.payoutCurrency ||
      services.config.defaultCurrency
    );
  }

  router.get("/", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const query = parseQuery(req, dashboardQuerySchema);
    const currency = await resolveCurrency(req, query.currency);

    const cache = getCache();
    const payload = await cache.getOrLoad(
      cacheKeys.merchantDashboard(auth.userId, currency, query.range),
      CACHE_TTL_SECONDS.merchantDashboard,
      async () => {
        // Counts ship with the overview so the dashboard makes one request
        // instead of also calling the links, customers and transactions lists.
        const [overview, links, customers, transactions] = await Promise.all([
          store.getDashboardOverview(auth.userId, currency, query.range),
          store.listPaymentLinks(auth.userId, { limit: 1, offset: 0 }),
          store.listCustomers(auth.userId, { limit: 1, offset: 0 }),
          store.listTransactions(auth.userId, { limit: 1, offset: 0 }),
        ]);
        return {
          ...overview,
          summary: {
            ...overview.summary,
            paymentLinkCount: links.total,
            customerCount: customers.total,
            transactionCount: transactions.total,
          },
        };
      },
    );

    sendData(res, payload);
  });

  router.get("/summary", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const query = parseQuery(req, dashboardQuerySchema);
    const currency = await resolveCurrency(req, query.currency);

    const cache = getCache();
    // Only the aggregate RPC is needed here; the overview also builds three
    // revenue series and a transaction preview that this endpoint discards.
    const summary = await cache.getOrLoad(
      cacheKeys.merchantDashboardSummary(auth.userId, currency),
      CACHE_TTL_SECONDS.merchantDashboard,
      () => store.getDashboardSummary(auth.userId, currency),
    );

    sendData(res, summary);
  });

  router.get("/analytics", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const query = parseQuery(req, dashboardQuerySchema);
    const currency = await resolveCurrency(req, query.currency);
    const overview = await store.getDashboardOverview(
      auth.userId,
      currency,
      query.range,
    );
    sendData(res, { currency, series: overview.series });
  });

  return router;
}
