import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { AppServices } from "../app.js";
import { requireAuthUser, requireStore } from "../app.js";
import { getCache } from "../cache/index.js";
import {
  CACHE_TTL_SECONDS,
  cacheFingerprint,
  cacheKeys,
} from "../cache/keys.js";
import { ApiError } from "../errors.js";
import { parseParams, parseQuery } from "../middleware/validate.js";
import { sendData } from "../response.js";
import { paginationSchema, uuidSchema } from "./schemas.js";

const idParamsSchema = z.object({ id: uuidSchema });

export function transactionsRouter(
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
    const result = await cache.getOrLoad(
      cacheKeys.merchantTransactions(
        auth.userId,
        cacheFingerprint(options),
      ),
      CACHE_TTL_SECONDS.merchantTransactions,
      () => store.listTransactions(auth.userId, options),
    );

    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  router.get("/:id", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const { id } = parseParams(req, idParamsSchema);
    const transaction = await store.getTransaction(auth.userId, id);
    if (!transaction) throw ApiError.notFound("Transaction not found.");
    sendData(res, transaction);
  });

  return router;
}
