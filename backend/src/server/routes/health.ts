import { Router, type RequestHandler } from "express";
import type { AppServices } from "../app.js";
import { getCache } from "../cache/index.js";
import { describeConfig } from "../config.js";
import { sendData } from "../response.js";

async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

async function databaseOk(services: AppServices): Promise<boolean> {
  return services.store && services.config.supabase.configured
    ? await withTimeout(
        services.store.checkHealth(),
        services.config.databaseHealthTimeoutMs,
        false,
      )
    : false;
}

/**
 * Public readiness probe. Deliberately minimal: it reveals only whether the
 * service can serve requests, never internal configuration.
 */
export function createReadinessHandler(services: AppServices): RequestHandler {
  return async (_req, res) => {
    const ready = await databaseOk(services);
    const status = ready ? "ok" : "degraded";

    res.status(ready ? 200 : 503).json({
      data: {
        status,
        service: "shonax-api",
        timestamp: new Date().toISOString(),
        checks: {
          database: ready ? "ok" : "unavailable",
        },
      },
      meta: { requestId: res.req.requestId },
    });
  };
}

/** Administrator-only detailed configuration summary. */
export function createDetailsHandler(services: AppServices): RequestHandler {
  return async (_req, res) => {
    const ready = await databaseOk(services);
    const cache = getCache();
    const cacheHealth = await withTimeout(cache.health(), 1_000, {
      configured: cache.enabled,
      adapter: null,
      reachable: false,
      metrics: { hits: 0, misses: 0, errors: 0, hitRate: null },
    });

    sendData(res, {
      status: ready ? "ok" : "degraded",
      checks: {
        database: ready ? "ok" : "unavailable",
        paymentProvider: services.provider.configured
          ? "configured"
          : "unconfigured",
        notifications: services.config.notifications.configured
          ? "configured"
          : "unconfigured",
        // Never includes the Redis URL or credentials.
        cache: cacheHealth,
      },
      config: describeConfig(services.config),
    });
  };
}

export function healthRouter(services: AppServices, requireAdmin: RequestHandler) {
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
  router.get("/health/details", requireAdmin, createDetailsHandler(services));
  return router;
}
