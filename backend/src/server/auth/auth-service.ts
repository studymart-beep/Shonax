import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { MfaFactorSummary } from "../../contracts/index.js";
import type { Role } from "../../auth/roles.js";
import { isRole } from "../../auth/roles.js";
import type { AppConfig } from "../config.js";
import type { Logger } from "../logger.js";
import type { MfaFactorAdmin } from "./mfa-service.js";

export type VerifiedIdentity = {
  id: string;
  email: string | null;
  emailVerified: boolean;
  /** True when the account has at least one verified TOTP factor. */
  mfaRequired: boolean;
  /** Assurance level carried by the verified Supabase JWT. */
  aal: string;
};

export interface AuthService {
  verifyAccessToken(token: string): Promise<VerifiedIdentity | null>;
  getRole(userId: string): Promise<Role>;
}

function readAal(token: string): string {
  const segment = token.split(".")[1];
  if (!segment) return "aal1";
  try {
    const payload = JSON.parse(
      Buffer.from(segment, "base64url").toString("utf8"),
    ) as { aal?: unknown };
    return typeof payload.aal === "string" ? payload.aal : "aal1";
  } catch {
    return "aal1";
  }
}

export class SupabaseAuthService implements AuthService, MfaFactorAdmin {
  private readonly client: SupabaseClient;

  constructor(
    config: AppConfig,
    private readonly logger: Logger,
  ) {
    if (!config.supabase.url || !config.supabase.serviceRoleKey) {
      throw new Error("Supabase auth service requires server credentials.");
    }

    this.client = createClient(
      config.supabase.url,
      config.supabase.serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
        global: {
          headers: { "X-Client-Info": "shonax-backend/0.1.0" },
        },
      },
    );
  }

  async verifyAccessToken(token: string): Promise<VerifiedIdentity | null> {
    try {
      const { data, error } = await this.client.auth.getUser(token);

      if (error || !data.user) return null;

      const mfaRequired =
        data.user.factors !== undefined
          ? data.user.factors.some(
              (factor) =>
                factor.factor_type === "totp" && factor.status === "verified",
            )
          : (await this.listMfaFactors(data.user.id)).some(
              (factor) =>
                factor.type === "totp" && factor.status === "verified",
            );

      return identityFromUser(data.user, mfaRequired, readAal(token));
    } catch (error) {
      this.logger.warn({ err: error }, "Supabase token verification failed");
      return null;
    }
  }

  async listMfaFactors(userId: string): Promise<MfaFactorSummary[]> {
    const { data, error } = await this.client.auth.admin.mfa.listFactors({
      userId,
    });

    if (error) {
      this.logger.error({ err: error, userId }, "MFA factor list failed");
      throw error;
    }

    return (data?.factors ?? []).map((factor) => ({
      id: factor.id,
      type: factor.factor_type,
      status: factor.status ?? "unverified",
      friendlyName: factor.friendly_name ?? null,
      createdAt: factor.created_at ?? "",
    }));
  }

  async deleteMfaFactor(userId: string, factorId: string): Promise<void> {
    const { error } = await this.client.auth.admin.mfa.deleteFactor({
      userId,
      id: factorId,
    });

    if (error) {
      this.logger.error(
        { err: error, userId, factorId },
        "MFA factor deletion failed",
      );
      throw error;
    }
  }

  /**
   * Roles are read exclusively from the server-controlled public.user_roles
   * table. Frontend metadata, headers and user-editable profile fields never
   * grant administrative access.
   */
  async getRole(userId: string): Promise<Role> {
    const { data, error } = await this.client
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle<{ role: string }>();

    if (error) {
      // Fail closed for privileged access. A missing/failed role lookup gives
      // the normal customer role, never admin.
      this.logger.error(
        { err: error, userId },
        "Role lookup failed; defaulting to customer access",
      );
      return "user";
    }

    return data && isRole(data.role) ? data.role : "user";
  }

  /** Used by health checks to confirm the Supabase project responds. */
  async ping(): Promise<boolean> {
    try {
      const { error } = await this.client
        .from("profiles")
        .select("id", { head: true, count: "exact" })
        .limit(1);
      return !error;
    } catch {
      return false;
    }
  }
}

function identityFromUser(
  user: User,
  mfaRequired: boolean,
  aal: string,
): VerifiedIdentity {
  return {
    id: user.id,
    email: user.email ?? null,
    emailVerified: Boolean(user.email_confirmed_at || user.confirmed_at),
    mfaRequired,
    aal,
  };
}
