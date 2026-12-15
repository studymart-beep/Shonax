import { Router, type Request, type RequestHandler, type Response } from "express";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireStore } from "../app.js";
import { sendData, sendError } from "../response.js";
import { parseBody } from "../middleware/validate.js";
import { ApiError } from "../errors.js";
import { z } from "zod";
import type { CustomerPayoutAccount, PayoutAccount } from "../../contracts/index.js";

/** Unwrap known API errors (validation, database 503, …) instead of masking them as 500. */
function sendRouteError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof ApiError) {
    sendError(res, error.status, error.code, error.message, error.details);
    return;
  }
  sendError(res, 500, "internal_error", fallbackMessage);
}

/** Strip internal settlement identifiers from customer-facing responses. */
function toCustomerPayout(payout: PayoutAccount): CustomerPayoutAccount {
  const { subaccountCode: _internal, ...customer } = payout;
  return customer;
}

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
      const store = requireStore(services);
      const payout = await store.getPayoutAccount(auth.userId);
      if (!payout.hasAccount || !payout.payout) {
        return sendData(res, { hasAccount: false, payout: null });
      }
      sendData(res, { hasAccount: true, payout: toCustomerPayout(payout.payout) });
    } catch (error) {
      services.logger.error({ err: error }, "payout-account get error");
      sendRouteError(res, error, "We couldn't load your settlement account. Please try again later.");
    }
  });

  /** POST /api/v1/account/payout-account */
  router.post(
    "/",
    async (req: Request, res: Response) => {
      try {
        const auth = requireAuthUser(req);
        const store = requireStore(services);

        const body = parseBody(req, z.object({
          bankName: z.string().trim().min(1).max(200),
          accountNumber: z.string().trim().min(1).max(30),
        }));

        const { bankName, accountNumber } = body;

        // Idempotency: a merchant with an existing subaccount keeps it.
        // Never create a second provider subaccount for the same merchant
        // (the previous flow orphaned one on every re-save).
        const existing = await store.getPayoutAccount(auth.userId);
        if (existing.payout?.subaccountCode?.trim()) {
          return sendData(res, {
            hasAccount: true,
            payout: toCustomerPayout(existing.payout),
            alreadyConnected: true,
          });
        }

        if (!services.paymentService) {
          return sendError(res, 503, "service_unavailable", "Settlement setup is temporarily unavailable. Please try again later.");
        }
        const paymentService = services.paymentService;

        // Step 1: Resolve the bank account with Paystack
        const resolution = await paymentService.resolveBankAccount(
          auth.userId,
          bankName,
          accountNumber,
        );

        if (!resolution.success) {
          return sendError(res, 400, "payout_resolution_failed", resolution.error || "We couldn't verify that bank account. Please check the details and try again.");
        }

        const verifiedAccountName =
          resolution.verifiedAccountName?.trim() || bankName;

        // Step 2: Create the Paystack subaccount automatically with the
        // verified bank details (no manual merchant step).
        const subaccountCreation = await paymentService.createPaystackSubaccount(
          auth.userId,
          bankName,
          verifiedAccountName,
          accountNumber,
        );

        if (!subaccountCreation.success || !subaccountCreation.subaccountCode) {
          return sendError(res, 400, "settlement_setup_failed", subaccountCreation.error || "We couldn't finish setting up your settlement account. Please try again.");
        }

        // Step 3: Upsert the payout account with the subaccount code. Only the
        // masked account number is persisted and returned; the raw value is
        // used for provider onboarding and then discarded.
        const last4 = accountNumber.replace(/\s+/g, "").slice(-4);
        const saved = await store.upsertPayoutAccount(auth.userId, {
          bankName,
          accountNumber: `****${last4}`,
          verifiedAccountName,
          subaccountCode: subaccountCreation.subaccountCode,
        });
        const payout: PayoutAccount = saved.payout;

        // Also audit the action
        await store.audit({
          ...auditActor(req),
          action: "account.payout-account.created",
          resourceType: "payout_account",
          resourceId: auth.userId,
          metadata: {
            bankName,
            verifiedAccountName,
            subaccountCode: subaccountCreation.subaccountCode,
          },
        });

        try {
          await services.notificationService?.accountEvent(auth.userId, {
            category: "payout_account",
            title: "Settlement account saved",
            body: `Your settlement bank account at ${bankName} ending in ${last4} was verified and saved.`,
            dedupeKey: `payout-account:${auth.userId}:${subaccountCreation.subaccountCode}`,
            metadata: { bankName, last4 },
          });
        } catch (error) {
          services.logger.warn(
            { err: error, userId: auth.userId },
            "Payout account notification could not be created",
          );
        }

        sendData(res, { hasAccount: true, payout: toCustomerPayout(payout) });
      } catch (error) {
        services.logger.error({ err: error }, "payout-account post error");
        sendRouteError(res, error, "We couldn't save your settlement account. Please try again later.");
      }
    },
  );

  /** POST /api/v1/account/payout-account/confirm */
  router.post("/confirm", async (req: Request, res: Response) => {
    try {
      const auth = requireAuthUser(req);
      const store = requireStore(services);

      const payout = await store.getPayoutAccount(auth.userId);
      if (!payout.hasAccount) {
        return sendError(res, 404, "no_payout_account", "No settlement account found. Add your bank account first.");
      }

      // If subaccount code is already set, the merchant has already confirmed.
      if (payout.payout?.subaccountCode) {
        return sendData(res, {
          alreadyConfirmed: true,
          payout: payout.payout ? toCustomerPayout(payout.payout) : null,
        });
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
          title: "Settlement account confirmed",
          // No subaccount exists yet on this path, so do not claim the
          // merchant can receive settlements.
          body: "Your settlement bank details were confirmed. Connect the account in Settings to finish receiving settlements.",
          dedupeKey: `payout-account-confirmed:${auth.userId}`,
          metadata: {},
        });
      } catch (error) {
        services.logger.warn(
          { err: error, userId: auth.userId },
          "Payout confirmation notification could not be created",
        );
      }

      sendData(res, {
        alreadyConfirmed: false,
        payout: payout.payout ? toCustomerPayout(payout.payout) : null,
      });
    } catch (error) {
      services.logger.error({ err: error }, "payout-account confirm error");
      sendRouteError(res, error, "Could not confirm payout account.");
    }
  });

  return router;
}