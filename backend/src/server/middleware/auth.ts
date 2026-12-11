import type { RequestHandler } from "express";
import { ApiError } from "../errors.js";
import type { AuthService } from "../auth/auth-service.js";

function readBearer(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token, extra] = header.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== "bearer" || !token || extra) return null;
  return token;
}

export function createAuthMiddleware(auth: AuthService | null) {
  const authenticate: RequestHandler = async (req, _res, next) => {
    if (!auth) {
      return next(
        ApiError.unavailable(
          "Authentication is not configured on this backend deployment.",
        ),
      );
    }

    const token = readBearer(req.header("authorization"));
    if (!token) return next(ApiError.unauthorized());

    const identity = await auth.verifyAccessToken(token);
    if (!identity) {
      return next(
        ApiError.unauthorized("Your session is invalid or has expired."),
      );
    }

    if (!identity.emailVerified) {
      return next(
        new ApiError(
          403,
          "email_not_verified",
          "Verify your email address before using this API.",
        ),
      );
    }

    const role = await auth.getRole(identity.id);

    req.auth = {
      userId: identity.id,
      email: identity.email,
      role,
      emailVerified: identity.emailVerified,
      token,
    };

    return next();
  };

  const requireAdmin: RequestHandler = (req, res, next) => {
    authenticate(req, res, (error) => {
      if (error) return next(error);

      if (!req.auth) return next(ApiError.unauthorized());

      if (req.auth.role !== "admin") {
        return next(
          ApiError.forbidden("Administrator access is required for this endpoint."),
        );
      }

      return next();
    });
  };

  return { authenticate, requireAdmin };
}
