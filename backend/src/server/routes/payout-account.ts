import { Router, type Request, type RequestHandler, type Response } from "express";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireStore } from "../app.js";
import { sendData, sendError } from "../response.js";
import { parseBody } from "../middleware/validate.js";
import { z } from "zod";

export function payoutAccountRouter(
  services: AppServices,
  requireAuth: RequestHandler,
) {
  const router = Router();
  router.use(requireAuth);

  /** GET /api/v1/account/payout-account */
  router.get("/", async (req: Request, res: Response) => {
    try {
      const auth = requireAuthUser(req);
      const store = requireStore(services) as any;
      const payout = await store.getPayoutAccount(auth.userId);
      if (!payout || payout.hasAccount !== true || !payout.payout) {
        return sendData(res, { hasAccount: false, payout: null });
      }
      sendData(res, { hasAccount: true, payout: payout.payout });
    } catch (error) {
      services.logger.error({ err: error }, "payout-account get error");
      sendError(res, 500, "internal_error", "Could not load payout account.");
    }
  });

  /** POST /api/v1/account/payout-account */
  router.post(
    "/",
    async (req: Request, res: Response) => {
      try {
        const auth = requireAuthUser(req);
        const store = requireStore(services) as any;

        const body = parseBody(req, z.object({
          bankName: z.string().trim().min(1).max(200),
          accountNumber: z.string().trim().min(1).max(30),
        }));

        const { bankName, accountNumber } = body;

        // Use the payment service to resolve the bank account via Paystack
        const paymentService = services.paymentService as any;

        // Step 1: Resolve the bank account with Paystack
        const resolution = await paymentService.resolveBankAccount(
          auth.userId,
          bankName,
          accountNumber,
        );

        if (!resolution.success) {
          return sendError(res, 400, "payout_resolution_failed", resolution.error || "Bank account resolution failed.");
        }

        // Step 2: Create Paystack subaccount with the verified bank details
        const subaccountCreation = await paymentService.createPaystackSubaccount(
          auth.userId,
          bankName,
          resolution.verifiedAccountName!,
          accountNumber,
        );

        if (!subaccountCreation.success || !subaccountCreation.subaccountCode) {
          return sendError(res, 400, "subaccount_creation_failed", subaccountCreation.error || "Paystack subaccount creation failed.");
        }

        // Step 3: Upsert the payout account with the subaccount code. Only the
        // masked account number is persisted and returned; the raw value is
        // used for provider onboarding and then discarded.
        const last4 = accountNumber.replace(/\s+/g, "").slice(-4);
        const payout = await store.upsertPayoutAccount(auth.userId, {
          bankName,
          accountNumber: `****${last4}`,
          verifiedAccountName: resolution.verifiedAccountName!,
          subaccountCode: subaccountCreation.subaccountCode,
        });

        // Also audit the action
        await store.audit({
          ...auditActor(req),
          action: "account.payout-account.created",
          resourceType: "payout_account",
          resourceId: auth.userId,
          metadata: {
            bankName,
            verifiedAccountName: resolution.verifiedAccountName!,
            subaccountCode: subaccountCreation.subaccountCode,
          },
        });

        try {
          await services.notificationService?.accountEvent(auth.userId, {
            category: "payout_account",
            title: "Payout account saved",
            body: `Your payout bank account at ${bankName} ending in ${last4} was verified and saved.`,
            dedupeKey: `payout-account:${auth.userId}:${subaccountCreation.subaccountCode}`,
            metadata: { bankName, last4 },
          });
        } catch (error) {
          services.logger.warn(
            { err: error, userId: auth.userId },
            "Payout account notification could not be created",
          );
        }

        sendData(res, { hasAccount: true, payout });
      } catch (error: any) {
        services.logger.error({ err: error }, "payout-account post error");
        if (error.code === "validation") {
          return sendError(res, 400, "validation_error", error.message);
        }
        sendError(res, 500, "internal_error", "Could not save payout account.");
      }
    },
  );

  /** POST /api/v1/account/payout-account/confirm */
  router.post("/confirm", async (req: Request, res: Response) => {
    try {
      const auth = requireAuthUser(req);
      const store = requireStore(services) as any;

      const payout = await store.getPayoutAccount(auth.userId);
      if (!payout || payout.hasAccount === false) {
        return sendError(res, 404, "no_payout_account", "No payout account found. Add your bank account first.");
      }

      // If subaccount code is already set, the merchant has already confirmed.
      if (payout.payout?.subaccountCode) {
        return sendData(res, { alreadyConfirmed: true, payout });
      }

      // Mark as confirmed (the actual subaccount creation may have happened
      // elsewhere or this is a confirmation step)
      await store.confirmPayoutAccount(auth.userId);

      await store.audit({
        ...auditActor(req),
        action: "account.payout-account.confirmed",
        resourceType: "payout_account",
        resourceId: auth.userId,
        metadata: {},
      });

      try {
        await services.notificationService?.accountEvent(auth.userId, {
          category: "payout_account",
          title: "Payout account confirmed",
          body: "Your payout account was confirmed and is ready to receive settlements.",
          dedupeKey: `payout-account-confirmed:${auth.userId}`,
          metadata: {},
        });
      } catch (error) {
        services.logger.warn(
          { err: error, userId: auth.userId },
          "Payout confirmation notification could not be created",
        );
      }

      sendData(res, { alreadyConfirmed: false, payout });
    } catch (error: any) {
      services.logger.error({ err: error }, "payout-account confirm error");
      sendError(res, 500, "internal_error", "Could not confirm payout account.");
    }
  });

  return router;
}