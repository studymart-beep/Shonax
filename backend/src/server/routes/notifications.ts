import { Router, type Request, type RequestHandler } from "express";
import type { AppServices } from "../app.js";
import { requireAuthUser, requireStore } from "../app.js";
import { ApiError } from "../errors.js";
import { sendData } from "../response.js";

const MAX_LIMIT = 50;

function readInt(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback;
}

/**
 * In-app notification center. Every read and mutation is scoped to the
 * authenticated owner by the data store; one merchant can never observe or
 * mark another merchant's notifications.
 */
export function notificationsRouter(
  services: AppServices,
  requireAuth: RequestHandler,
) {
  const router = Router();
  router.use(requireAuth);

  router.get("/", async (req: Request, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);

    const limit = Math.min(
      Math.max(readInt(req.query.limit, 20), 1),
      MAX_LIMIT,
    );
    const offset = readInt(req.query.offset, 0);

    sendData(res, await store.listNotifications(auth.userId, { limit, offset }));
  });

  router.post("/read-all", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const updated = await store.markAllNotificationsRead(auth.userId);
    sendData(res, { updated });
  });

  router.post("/:id/read", async (req: Request, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const id = String(req.params.id);

    if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
      throw ApiError.validation("Notification id must be a valid UUID.", {
        id: "Invalid notification id.",
      });
    }

    const found = await store.markNotificationRead(auth.userId, id);
    if (!found) {
      throw ApiError.notFound("Notification not found.");
    }

    sendData(res, { read: true });
  });

  return router;
}
