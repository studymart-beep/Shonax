import { Router, type RequestHandler } from "express";
import type { AppServices } from "../app.js";
import { requireAuthUser, requireStore } from "../app.js";
import { getCache } from "../cache/index.js";
import {
  CACHE_TTL_SECONDS,
  cacheFingerprint,
  cacheKeys,
} from "../cache/keys.js";
import { parseQuery } from "../middleware/validate.js";
import { sendData } from "../response.js";
import { paginationSchema } from "./schemas.js";

export function payoutsRouter(
  services: AppServices,
  authenticate: RequestHandler,
) {
  const router = Router();
  router.use(authenticate);

  /**
   * GET /api/v1/payouts/summary
   *
   * Exact per-currency/per-status totals from the settlement ledger. This is
   * never derived from successful customer payments.
   */
  router.get("/summary", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const cache = getCache();
    const totals = await cache.getOrLoad(
      cacheKeys.merchantPayoutSummary(auth.userId),
      CACHE_TTL_SECONDS.merchantPayouts,
      () => store.payoutTotalsByCurrency(auth.userId),
    );
    sendData(res, { totals });
  });

  router.get("/", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);

    const cache = getCache();
    const result = await cache.getOrLoad(
      cacheKeys.merchantPayouts(auth.userId, cacheFingerprint(options)),
      CACHE_TTL_SECONDS.merchantPayouts,
      () => store.listPayouts(auth.userId, options),
    );

    // Only the destination recorded with the payout is shown. The merchant's
    // current bank account must never be substituted into historical rows.
    sendData(
      res,
      result.items.map((payout) => ({
        ...payout,
        bankName: payout.destinationBankName ?? null,
        bankAccountNumber: payout.destinationAccountNumber ?? null,
        accountName: payout.destinationAccountName ?? null,
        destinationRecorded: Boolean(
          payout.destinationBankName || payout.destinationAccountNumber,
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

  return router;
}
