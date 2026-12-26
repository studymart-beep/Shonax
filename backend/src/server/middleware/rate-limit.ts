import { rateLimit } from "express-rate-limit";
import type { Request, RequestHandler } from "express";
import type { AppConfig } from "../config.js";

export function apiRateLimiter(config: AppConfig): RequestHandler {
  return rateLimit({
    windowMs: config.rateLimitWindowMs,
    limit: config.rateLimitMax,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => config.env === "test",
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: "rate_limited",
          message: "Too many requests. Please try again later.",
        },
        requestId: res.req.requestId,
      });
    },
  });
}

export function publicRateLimiter(config: AppConfig): RequestHandler {
  return rateLimit({
    windowMs: config.rateLimitWindowMs,
    limit: config.publicRateLimitMax,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => config.env === "test",
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: "rate_limited",
          message: "Too many requests. Please try again later.",
        },
        requestId: res.req.requestId,
      });
    },
  });
}

/**
 * Per-account limit for backup recovery-code attempts. Applied after bearer
 * authentication so the key is the authenticated user id, not a spoofable
 * header. Combined with the global API limiter this bounds both online
 * guessing per account and spray attempts across accounts.
 */
export function mfaRecoveryRateLimiter(config: AppConfig): RequestHandler {
  return rateLimit({
    windowMs: config.mfa.recoveryWindowMs,
    limit: config.mfa.recoveryLimit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: (req) => {
      const auth = (req as Request).auth;
      return auth?.userId ? `mfa-recovery:${auth.userId}` : "mfa-recovery:anonymous";
    },
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: "mfa_recovery_rate_limited",
          message: "Too many recovery attempts. Please wait and try again.",
        },
        requestId: res.req.requestId,
      });
    },
  });
}

/** Tighter limit for guest upload authorization and completion endpoints. */
export function uploadRateLimiter(config: AppConfig): RequestHandler {
  return rateLimit({
    windowMs: config.rateLimitWindowMs,
    limit: config.uploads.publicRateLimitMax,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => config.env === "test",
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: "upload_rate_limited",
          message: "Too many upload attempts. Please wait and try again.",
        },
        requestId: res.req.requestId,
      });
    },
  });
}
