import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { Role } from "../../auth/roles.js";
import { isRole } from "../../auth/roles.js";
import type { AppConfig } from "../config.js";
import type { Logger } from "../logger.js";

export type VerifiedIdentity = {
  id: string;
  email: string | null;
  emailVerified: boolean;
};

export interface AuthService {
  verifyAccessToken(token: string): Promise<VerifiedIdentity | null>;
  getRole(userId: string): Promise<Role>;
}

export class SupabaseAuthService implements AuthService {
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

      return identityFromUser(data.user);
    } catch (error) {
      this.logger.warn({ err: error }, "Supabase token verification failed");
      return null;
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

function identityFromUser(user: User): VerifiedIdentity {
  return {
    id: user.id,
    email: user.email ?? null,
    emailVerified: Boolean(user.email_confirmed_at || user.confirmed_at),
  };
}
