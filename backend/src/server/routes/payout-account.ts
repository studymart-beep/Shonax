import { Router, type Request, type RequestHandler, type Response } from "express";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireStore } from "../app.js";
import { sendData, sendError } from "../response.js";
import { parseBody } from "../middleware/validate.js";
import { ApiError } from "../errors.js";
import { z } from "zod";
import type { CustomerPayoutAccount, PayoutAccount } from "../../contracts/index.js";
import { invalidateFinancialCaches } from "../cache/index.js";
import { normalizeSettlementCode } from "../payments/subaccount.js";

/** Unwrap known API errors (validation, database 503, …) instead of masking them as 500. */
function sendRouteError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof ApiError) {
    sendError(res, error.status, error.code, error.message, error.details);
    return;
  }
  sendError(res, 500, "internal_error", fallbackMessage);
}

/** True only when the stored identifier is usable by the active provider. */
function isSettlementReady(
  providerName: string,
  payout: PayoutAccount | null,
): boolean {
  return Boolean(
    payout && normalizeSettlementCode(providerName, payout.subaccountCode),
  );
}

/** Strip internal settlement identifiers from customer-facing responses. */
function toCustomerPayout(
  services: AppServices,
  payout: PayoutAccount,
): CustomerPayoutAccount {
  const { subaccountCode: _internal, ...customer } = payout;
  return {
    ...customer,
    settlementReady: isSettlementReady(services.provider.name, payout),
  };
}

export function payoutAccountRouter(
  services: AppServices,
  requireAuth: RequestHandler,
) {
  const router = Router();
  router.use(requireAuth);

  /**
   * GET /api/v1/account/payout-account/banks
   *
   * Settlement banks supported by the active provider, so the merchant form
   * can offer exact names instead of relying on free-text matching.
   */
  router.get("/banks", async (req: Request, res: Response) => {
    try {
      requireAuthUser(req);
      if (!services.paymentService) {
        return sendError(
          res,
          503,
          "service_unavailable",
          "Settlement setup is temporarily unavailable. Please try again later.",
        );
      }
      const result = await services.paymentService.listSettlementBanks();
      sendData(res, result);
    } catch (error) {
      services.logger.error({ err: error }, "payout-account banks error");
      sendRouteError(
        res,
        error,
        "We couldn't load the supported banks. You can still enter your bank name.",
      );
    }
  });

  /** GET /api/v1/account/payout-account */
  router.get("/", async (req: Request, res: Response) => {
    try {
      const auth = requireAuthUser(req);
      const store = requireStore(services);
      const payout = await store.getPayoutAccount(auth.userId);
      if (!payout.hasAccount || !payout.payout) {
        return sendData(res, { hasAccount: false, payout: null });
      }
      sendData(res, {
        hasAccount: true,
        payout: toCustomerPayout(services, payout.payout),
      });
    } catch (error) {
      services.logger.error({ err: error }, "payout-account get error");
      sendRouteError(res, error, "We couldn't load your settlement account. Please try again later.");
    }
  });

  /**
   * POST /api/v1/account/payout-account
   *
   * Creates the settlement subaccount once, or updates the existing one.
   * A bank change is a sensitive financial operation:
   *  - the authenticated owner is the only account touched;
   *  - the new account is resolved with the provider first;
   *  - an existing account requires an explicit confirmation;
   *  - the provider update is read back and verified;
   *  - the database is written only after that verification;
   *  - before/after values are audited.
   */
  router.post(
    "/",
    async (req: Request, res: Response) => {
      try {
        const auth = requireAuthUser(req);
        const store = requireStore(services);

        const body = parseBody(req, z.object({
          bankName: z.string().trim().min(1).max(200),
          accountNumber: z.string().trim().min(1).max(30),
          confirmChange: z.boolean().optional(),
        }));

        const { bankName, confirmChange } = body;
        const accountNumber = body.accountNumber.replace(/\s+/g, "");

        if (!/^\d{6,30}$/.test(accountNumber)) {
          return sendError(res, 400, "validation_error", "Use a valid bank account number (digits only).");
        }

        if (!services.paymentService) {
          return sendError(res, 503, "service_unavailable", "Settlement setup is temporarily unavailable. Please try again later.");
        }
        const paymentService = services.paymentService;

        // Ownership: always read the authenticated owner's own row.
        const existing = await store.getPayoutAccount(auth.userId);
        // A stored value that the provider cannot use (for example a legacy
        // numeric id) is treated as no subaccount, so the merchant can repair
        // it by reconnecting instead of being stuck on an unusable code.
        const existingSubaccount = normalizeSettlementCode(
          services.provider.name,
          existing.payout?.subaccountCode,
        );

        // Step 1: resolve the new bank account with the provider. Nothing is
        // saved and no subaccount is touched when this fails.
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
        const last4 = accountNumber.slice(-4);

        if (existingSubaccount && existing.payout) {
          const sameNumber =
            existing.payout.accountNumber.replace(/\D/g, "").slice(-4) === last4;
          const normalize = (value: string) =>
            value.toLowerCase().replace(/[^a-z0-9]/g, "");
          const sameBank =
            normalize(existing.payout.bankName) === normalize(bankName);
          const sameName =
            normalize(existing.payout.verifiedAccountName ?? "") ===
            normalize(verifiedAccountName);

          // Never claim an update happened when the details did not change.
          if (sameNumber && sameBank && sameName) {
            return sendData(res, {
              hasAccount: true,
              payout: toCustomerPayout(services, existing.payout),
              unchanged: true,
            });
          }

          if (!confirmChange) {
            return sendError(
              res,
              409,
              "confirmation_required",
              "Replacing your settlement bank account changes where your money is paid. Confirm the change before it is applied.",
            );
          }

          // Step 2: update the existing subaccount (never create a second).
          // The requested change is audited first so a failure halfway
          // through still has a record of the intended target.
          const maskAccount = (value: string | null | undefined) => {
            const digits = (value ?? "").replace(/\D/g, "");
            return digits ? `****${digits.slice(-4)}` : "****";
          };
          const redactName = (value: string | null | undefined) =>
            value?.trim() ? "[redacted]" : null;

          await store.audit({
            ...auditActor(req),
            action: "account.payout-account.update_requested",
            resourceType: "payout_account",
            resourceId: auth.userId,
            metadata: {
              previousBankName: existing.payout.bankName,
              previousAccountNumber: maskAccount(existing.payout.accountNumber),
              targetBankName: bankName,
              targetAccountNumber: `****${last4}`,
              targetAccountNameChanged: true,
              subaccountCode: existingSubaccount,
            },
          });

          const updated = await paymentService.updatePaystackSubaccount({
            subaccountCode: existingSubaccount,
            bankName,
            accountName: verifiedAccountName,
            accountNumber,
          });

          if (!updated.success) {
            return sendError(
              res,
              400,
              "settlement_update_failed",
              updated.error || "We couldn't verify the settlement account update. Your previous details are unchanged.",
            );
          }

          // Step 3: persist only after the provider confirmed the change.
          // One retry covers a transient database/network error; if it still
          // fails the provider and our record would disagree, so that is
          // reported explicitly instead of pretending success.
          let saved: Awaited<ReturnType<typeof store.upsertPayoutAccount>>;
          try {
            saved = await store.upsertPayoutAccount(auth.userId, {
              bankName,
              accountNumber: `****${last4}`,
              verifiedAccountName,
              subaccountCode: existingSubaccount,
            });
          } catch {
            try {
              saved = await store.upsertPayoutAccount(auth.userId, {
                bankName,
                accountNumber: `****${last4}`,
                verifiedAccountName,
                subaccountCode: existingSubaccount,
              });
            } catch (saveError) {
              services.logger.error(
                { err: saveError, userId: auth.userId, subaccountCode: existingSubaccount },
                "Paystack settlement update succeeded but the local payout account could not be saved",
              );
              await store
                .audit({
                  ...auditActor(req),
                  action: "account.payout-account.update_failed_after_provider",
                  resourceType: "payout_account",
                  resourceId: auth.userId,
                  metadata: {
                    targetBankName: bankName,
                    targetAccountNumber: `****${last4}`,
                    targetAccountNameChanged: true,
                    subaccountCode: existingSubaccount,
                  },
                })
                .catch(() => undefined);
              return sendError(
                res,
                500,
                "settlement_update_partial",
                "Paystack confirmed your new settlement bank details, but SHONAX could not save them locally. Contact support before receiving further settlements so the two records can be reconciled.",
              );
            }
          }

          await store.audit({
            ...auditActor(req),
            action: "account.payout-account.updated",
            resourceType: "payout_account",
            resourceId: auth.userId,
            metadata: {
              previousBankName: existing.payout.bankName,
              previousAccountNumber: maskAccount(existing.payout.accountNumber),
              previousAccountNamePresent: Boolean(existing.payout.verifiedAccountName),
              bankName,
              accountNumber: `****${last4}`,
              accountNameChanged: true,
              subaccountCode: existingSubaccount,
            },
          });

          try {
            await services.notificationService?.accountEvent(auth.userId, {
              category: "payout_account",
              title: "Settlement account updated",
              body: `Your settlement bank account was changed to ${bankName} ending in ${last4}. If you did not request this, contact SHONAX support immediately.`,
              dedupeKey: `payout-account-updated:${auth.userId}:${existingSubaccount}:${last4}:${bankName}`,
              metadata: { bankName, last4 },
            });
          } catch (error) {
            services.logger.warn(
              { err: error, userId: auth.userId },
              "Payout account notification could not be created",
            );
          }

          await invalidateFinancialCaches(auth.userId);
          return sendData(res, {
            hasAccount: true,
            payout: toCustomerPayout(services, saved.payout),
            updated: true,
          });
        }

        // No usable subaccount yet: create exactly one. The payment service
        // adopts an existing provider subaccount for the same bank account
        // first, so retries never create duplicates.
        const subaccountCreation = await paymentService.createPaystackSubaccount(
          auth.userId,
          bankName,
          verifiedAccountName,
          accountNumber,
        );

        if (!subaccountCreation.success || !subaccountCreation.subaccountCode) {
          return sendError(
            res,
            502,
            "settlement_setup_failed",
            `${subaccountCreation.error || "We couldn't finish setting up your settlement account."} Your bank details were verified, but nothing was saved. You can retry with the same details.`,
          );
        }

        const saved = await store.upsertPayoutAccount(auth.userId, {
          bankName,
          accountNumber: `****${last4}`,
          verifiedAccountName,
          subaccountCode: subaccountCreation.subaccountCode,
        });
        const payout: PayoutAccount = saved.payout;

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

        await invalidateFinancialCaches(auth.userId);
        sendData(res, { hasAccount: true, payout: toCustomerPayout(services, payout) });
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
      if (!payout.hasAccount || !payout.payout) {
        return sendError(res, 404, "no_payout_account", "No settlement account found. Add your bank account first.");
      }

      const subaccountCode = normalizeSettlementCode(
        services.provider.name,
        payout.payout.subaccountCode,
      );

      // A confirmed bank account that cannot receive settlements is not
      // "connected". Refuse to mark onboarding complete without a usable
      // provider subaccount; the merchant must reconnect the account.
      if (!subaccountCode) {
        return sendError(
          res,
          409,
          "settlement_setup_incomplete",
          "Your settlement account is not connected yet. Reconnect your bank account in Settings before confirming. Checkout stays unavailable until this succeeds.",
        );
      }

      // If the subaccount is already set, the merchant has already confirmed.
      if (payout.payout.subaccountCode) {
        return sendData(res, {
          alreadyConfirmed: true,
          payout: toCustomerPayout(services, payout.payout),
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
        payout: payout.payout ? toCustomerPayout(services, payout.payout) : null,
      });
    } catch (error) {
      services.logger.error({ err: error }, "payout-account confirm error");
      sendRouteError(res, error, "Could not confirm payout account.");
    }
  });

  return router;
}