import { Router, type RequestHandler } from "express";
import type { AppServices } from "../app.js";
import { describeConfig } from "../config.js";
import { sendData } from "../response.js";

async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

export function createReadinessHandler(services: AppServices): RequestHandler {
  return async (_req, res) => {
    const dbConnected =
      services.store && services.config.supabase.configured
        ? await withTimeout(
            services.store.checkHealth(),
            services.config.databaseHealthTimeoutMs,
            false,
          )
        : false;

    const ready = dbConnected;
    const status = ready ? "ok" : "degraded";

    res.status(ready ? 200 : 503).json({
      data: {
        status,
        service: "shonax-api",
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        checks: {
          database: dbConnected ? "ok" : "unavailable",
          paymentProvider: services.provider.configured
            ? "configured"
            : "unconfigured",
          notifications: services.config.notifications.configured
            ? "configured"
            : "unconfigured",
        },
        config: describeConfig(services.config),
      },
      meta: { requestId: res.req.requestId },
    });
  };
}

export function healthRouter(services: AppServices) {
  const router = Router();
  router.get("/health", createReadinessHandler(services));
  router.get("/health/ready", createReadinessHandler(services));
  router.get("/health/live", (_req, res) => {
    sendData(res, {
      status: "ok",
      service: "shonax-api",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    });
  });
  return router;
}
