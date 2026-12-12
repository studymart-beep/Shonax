import { Router, type Request, type RequestHandler } from "express";
import type { AppServices } from "../app.js";
import { auditActor, requireAuthUser, requireStore } from "../app.js";
import { ApiError } from "../errors.js";
import { parseBody } from "../middleware/validate.js";
import { sendData } from "../response.js";
import { accountSettingsSchema, profileUpdateSchema } from "./schemas.js";

export function sessionRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);

  router.get("/me", (req, res) => {
    const auth = requireAuthUser(req);
    sendData(res, {
      userId: auth.userId,
      email: auth.email,
      role: auth.role,
      emailVerified: auth.emailVerified,
    });
  });

  return router;
}

export function accountRouter(services: AppServices, requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);

  router.get("/profile", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const profile = await store.getProfile(auth.userId);
    if (!profile) {
      throw ApiError.notFound(
        "Your profile record is unavailable. Confirm the profiles migration has been applied.",
      );
    }
    sendData(res, profile);
  });

  router.patch("/profile", async (req: Request, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const body = parseBody(req, profileUpdateSchema);
    const existing = await store.getProfile(auth.userId);
    if (!existing) {
      throw ApiError.notFound(
        "Your profile record is unavailable. Confirm the profiles migration has been applied.",
      );
    }

    // Every account registers as Individual; an Individual may optionally
    // add a business name later (Settings/profile). accountType itself is
    // never writable through this endpoint (not part of the schema above).
    const businessName = body.businessName?.trim() ? body.businessName.trim() : null;

    if (existing.accountType === "business" && !businessName) {
      throw ApiError.validation("A business account requires a business name.", {
        businessName: "Business name is required.",
      });
    }

    const profile = await store.updateProfile(auth.userId, {
      fullName: body.fullName,
      phone: body.phone,
      businessName,
    });

    if (!profile) {
      throw ApiError.notFound("Your profile record could not be updated.");
    }

    await store.audit({
      ...auditActor(req),
      action: "account.profile.updated",
      resourceType: "profile",
      resourceId: auth.userId,
      metadata: {},
    });

    sendData(res, profile);
  });

  router.get("/settings", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    sendData(res, await store.getAccountSettings(auth.userId));
  });

  router.patch("/settings", async (req, res) => {
    const auth = requireAuthUser(req);
    const store = requireStore(services);
    const body = parseBody(req, accountSettingsSchema);
    const settings = await store.updateAccountSettings(auth.userId, body);

    await store.audit({
      ...auditActor(req),
      action: "account.settings.updated",
      resourceType: "account_settings",
      resourceId: auth.userId,
      metadata: { fields: Object.keys(body) },
    });

    sendData(res, settings);
  });

  return router;
}
