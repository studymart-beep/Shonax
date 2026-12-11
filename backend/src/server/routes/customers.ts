import { Router, type RequestHandler } from "express";
import type { AppServices } from "../app.js";
import { requireAuthUser, requireStore } from "../app.js";
import { parseQuery } from "../middleware/validate.js";
import { sendData } from "../response.js";
import { paginationSchema } from "./schemas.js";

export function customersRouter(
  services: AppServices,
  authenticate: RequestHandler,
) {
  const router = Router();
  router.use(authenticate);

  router.get("/", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const options = parseQuery(req, paginationSchema);
    const result = await store.listCustomers(auth.userId, options);
    sendData(res, result.items, 200, {
      limit: options.limit,
      offset: options.offset,
      total: result.total,
    });
  });

  return router;
}
