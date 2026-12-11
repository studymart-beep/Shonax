import type { RequestHandler } from "express";
import { ApiError } from "../errors.js";
import type { AppConfig } from "../config.js";

export function corsMiddleware(config: AppConfig): RequestHandler {
  const allowed = new Set(config.corsOrigins);

  return (req, res, next) => {
    const origin = req.header("origin");

    if (!origin) {
      // Server-to-server requests and health probes do not send Origin.
      return next();
    }

    if (!allowed.has(origin)) {
      return next(
        new ApiError(
          403,
          "cors_rejected",
          "This origin is not allowed to call the SHONAX API.",
        ),
      );
    }

    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Authorization, Content-Type, Idempotency-Key, X-Request-Id",
    );
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PATCH, DELETE, OPTIONS",
    );
    res.setHeader("Access-Control-Expose-Headers", "X-Request-Id");
    res.setHeader("Access-Control-Max-Age", "600");

    if (req.method === "OPTIONS") {
      return res.status(204).send();
    }

    return next();
  };
}
