import { Router, type Request, type RequestHandler } from "express";
import { z } from "zod";
import type { AppServices } from "../app.js";
import {
  auditActor,
  requireAuthUser,
  requireMfaService,
  requireStore,
} from "../app.js";
import { parseBody } from "../middleware/validate.js";
import { mfaRecoveryRateLimiter } from "../middleware/rate-limit.js";
import { sendData } from "../response.js";

const recoveryBodySchema = z.object({
  code: z.string().trim().min(1).max(40),
});

/**
 * Multi-factor authentication management.
 *
 * The browser owns enrollment and TOTP challenge verification through Supabase
 * Auth. These endpoints only deal with server-side concerns: confirming a
 * factor was actually verified, issuing hashed recovery codes, recovery, and
 * disabling after an aal2 session.
 */
export function mfaRouter(
  services: AppServices,
  requireAuth: RequestHandler,
  authenticatePreMfa: RequestHandler,
) {
  const router = Router();

  // Status must be readable from a signed-in aal1 session so the login screen
  // can decide whether to show the authenticator challenge.
  router.get("/status", authenticatePreMfa, async (req, res) => {
    const auth = requireAuthUser(req);
    const mfa = requireMfaService(services);
    sendData(res, await mfa.status(auth.userId, auth.aal));
  });

  // Recovery is the substitute second factor for a signed-in aal1 session, so
  // it is intentionally reachable before the aal2 check below, but every
  // attempt is rate limited per authenticated account.
  const recoveryLimiter = mfaRecoveryRateLimiter(services.config);
  router.post("/recover", authenticatePreMfa, recoveryLimiter, async (req: Request, res) => {
    const auth = requireAuthUser(req);
    const mfa = requireMfaService(services);
    const body = parseBody(req, recoveryBodySchema);

    sendData(
      res,
      await mfa.consumeRecoveryCode(auth.userId, body.code, auditActor(req)),
    );
  });

  // Everything below requires the second factor to have been verified already.
  router.use(requireAuth);

  router.post("/enrollment-complete", async (req: Request, res) => {
    const auth = requireAuthUser(req);
    const mfa = requireMfaService(services);
    sendData(
      res,
      await mfa.enrollmentComplete(auth.userId, auditActor(req)),
    );
  });

  router.post("/recovery-codes", async (req: Request, res) => {
    const auth = requireAuthUser(req);
    const mfa = requireMfaService(services);
    sendData(
      res,
      await mfa.generateRecoveryCodes(auth.userId, auditActor(req)),
    );
  });

  router.post("/disable", async (req: Request, res) => {
    const auth = requireAuthUser(req);
    const mfa = requireMfaService(services);

    // Disabling is destructive; record the identity that requested it.
    const store = requireStore(services);
    await store.audit({
      ...auditActor(req),
      action: "account.mfa.disable-requested",
      resourceType: "mfa",
      resourceId: auth.userId,
      metadata: { aal: auth.aal },
    });

    sendData(res, await mfa.disable(auth.userId, auditActor(req)));
  });

  return router;
}
