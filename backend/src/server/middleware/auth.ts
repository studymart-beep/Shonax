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
  /**
   * Validates the bearer token and attaches the identity. This intentionally
   * does not enforce the second factor so a signed-in user with a pending MFA
   * challenge can reach the narrowly scoped MFA endpoints.
   */
  const authenticatePreMfa: RequestHandler = async (req, _res, next) => {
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
      mfaRequired: identity.mfaRequired,
      mfaVerified: identity.aal === "aal2",
      aal: identity.aal,
      token,
    };

    return next();
  };

  /**
   * Full API authentication. Accounts with a verified authenticator factor must
   * present an aal2 session; an aal1 session is rejected with `mfa_required`.
   */
  const authenticate: RequestHandler = (req, res, next) => {
    authenticatePreMfa(req, res, (error) => {
      if (error) return next(error);
      if (!req.auth) return next(ApiError.unauthorized());

      if (req.auth.mfaRequired && !req.auth.mfaVerified) {
        return next(
          ApiError.mfaRequired(
            "Verify your authenticator app code before using this API.",
          ),
        );
      }

      return next();
    });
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

  return { authenticate, authenticatePreMfa, requireAdmin };
}
