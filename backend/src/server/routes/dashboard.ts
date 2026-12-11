import { Router, type Request, type RequestHandler } from "express";
import type { AppServices } from "../app.js";
import { requireAuthUser, requireStore } from "../app.js";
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
    const settings = await store.getAccountSettings(requireAuthUser(req).userId);
    return settings.payoutCurrency || services.config.defaultCurrency;
  }

  router.get("/", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const query = parseQuery(req, dashboardQuerySchema);
    const currency = await resolveCurrency(req, query.currency);
    sendData(res, await store.getDashboardOverview(auth.userId, currency, query.range));
  });

  router.get("/summary", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const query = parseQuery(req, dashboardQuerySchema);
    const currency = await resolveCurrency(req, query.currency);
    const overview = await store.getDashboardOverview(
      auth.userId,
      currency,
      query.range,
    );
    sendData(res, overview.summary);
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
