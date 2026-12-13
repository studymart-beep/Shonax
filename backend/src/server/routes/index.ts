import { Router } from "express";
import type { AppServices } from "../app.js";
import { createAuthMiddleware } from "../middleware/auth.js";
import { accountRouter, sessionRouter } from "./account.js";
import { adminRouter } from "./admin.js";
import { customersRouter } from "./customers.js";
import { dashboardRouter } from "./dashboard.js";
import { docsRouter } from "./docs.js";
import { healthRouter } from "./health.js";
import { paymentLinksRouter } from "./payment-links.js";
import { payoutsRouter } from "./payouts.js";
import { payoutAccountRouter } from "./payout-account.js";
import { publicRouter } from "./public.js";
import { reportsRouter } from "./reports.js";
import { transactionsRouter } from "./transactions.js";
import { webhooksRouter } from "./webhooks.js";
import { notificationsRouter } from "./notifications.js";
import { mfaRouter } from "./mfa.js";

export function createApiRouter(input: {
  services: AppServices;
  auth: ReturnType<typeof createAuthMiddleware>;
}) {
  const router = Router();
  const { services, auth } = input;

  router.use(healthRouter(services, auth.requireAdmin));
  router.use(docsRouter(services, auth.requireAdmin, services.config.apiDocsEnabled));
  router.use("/webhooks", webhooksRouter(services));
  router.use("/public", publicRouter(services, auth.authenticate));
  router.use("/auth", sessionRouter(auth.authenticate));
  router.use(
    "/account/notifications",
    notificationsRouter(services, auth.authenticate),
  );
  router.use(
    "/account/mfa",
    mfaRouter(services, auth.authenticate, auth.authenticatePreMfa),
  );
  router.use("/account", accountRouter(services, auth.authenticate));
  router.use(
    "/account/payout-account",
    payoutAccountRouter(services, auth.authenticate),
  );
  router.use("/dashboard", dashboardRouter(services, auth.authenticate));
  router.use("/payment-links", paymentLinksRouter(services, auth.authenticate));
  router.use("/transactions", transactionsRouter(services, auth.authenticate));
  router.use("/customers", customersRouter(services, auth.authenticate));
  router.use("/payouts", payoutsRouter(services, auth.authenticate));
  router.use("/reports", reportsRouter(services, auth.authenticate));
  router.use("/admin", adminRouter(services, auth.requireAdmin));

  return router;
}
