import type {
  MfaFactorSummary,
  MfaRecoveryCodesResponse,
  MfaRecoveryResponse,
  MfaStatus,
} from "../../contracts/index.js";
import type { DataStore } from "../data/types.js";
import { ApiError } from "../errors.js";
import type { Logger } from "../logger.js";
import type { NotificationService } from "../notifications/notification-service.js";
import {
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyRecoveryCode,
} from "./recovery-codes.js";

/** The narrow admin surface MFA needs. Implemented by SupabaseAuthService. */
export interface MfaFactorAdmin {
  listMfaFactors(userId: string): Promise<MfaFactorSummary[]>;
  deleteMfaFactor(userId: string, factorId: string): Promise<void>;
}

export type MfaAuditContext = {
  actorId: string | null;
  actorRole: string;
  ipAddress: string | null;
  userAgent: string | null;
};

function verifiedTotp(factors: MfaFactorSummary[]): MfaFactorSummary[] {
  return factors.filter(
    (factor) => factor.type === "totp" && factor.status === "verified",
  );
}

export class MfaService {
  constructor(
    private readonly store: DataStore,
    private readonly admin: MfaFactorAdmin | null,
    private readonly notifications: NotificationService | null,
    private readonly logger: Logger,
    private readonly options: { recoveryCodeCount: number; now?: () => number },
  ) {}

  private now(): number {
    return this.options.now ? this.options.now() : Date.now();
  }

  private requireAdmin(): MfaFactorAdmin {
    if (!this.admin) {
      throw ApiError.unavailable(
        "Two-step verification settings are temporarily unavailable. Please try again later.",
      );
    }
    return this.admin;
  }

  private async factors(userId: string): Promise<MfaFactorSummary[]> {
    const admin = this.requireAdmin();
    try {
      return await admin.listMfaFactors(userId);
    } catch (error) {
      this.logger.error({ err: error, userId }, "MFA factor lookup failed");
      throw ApiError.unavailable(
        "We couldn't load your two-step verification settings. Please try again later.",
      );
    }
  }

  async status(userId: string, aal: string): Promise<MfaStatus> {
    const factors = verifiedTotp(await this.factors(userId));
    const recoveryCodesRemaining =
      await this.store.countUnusedRecoveryCodes(userId);

    return {
      enabled: factors.length > 0,
      aal,
      factors,
      recoveryCodesRemaining,
    };
  }

  /** Called after the browser verifies a TOTP factor with Supabase. */
  async enrollmentComplete(
    userId: string,
    actor: MfaAuditContext,
  ): Promise<{ enabled: boolean }> {
    const factors = verifiedTotp(await this.factors(userId));

    if (factors.length === 0) {
      throw ApiError.conflict(
        "No verified authenticator was found. Complete verification before turning on two-step verification.",
      );
    }

    await this.store.audit({
      ...actor,
      action: "account.mfa.enabled",
      resourceType: "mfa",
      resourceId: userId,
      metadata: { factorCount: factors.length },
    });

    await this.notifications?.securityEvent(userId, {
      action: "mfa.enabled",
      summary:
        "Two-step verification was enabled on your SHONAX account with an authenticator app.",
      dedupeKey: userId,
      metadata: { factorCount: factors.length },
    });

    return { enabled: true };
  }

  async generateRecoveryCodes(
    userId: string,
    actor: MfaAuditContext,
  ): Promise<MfaRecoveryCodesResponse> {
    const factors = verifiedTotp(await this.factors(userId));
    if (factors.length === 0) {
      throw ApiError.conflict(
        "Enable an authenticator app before generating recovery codes.",
      );
    }

    const codes = generateRecoveryCodes(this.options.recoveryCodeCount);
    const hashes = codes.map(hashRecoveryCode);
    await this.store.replaceRecoveryCodes(userId, hashes);

    await this.store.audit({
      ...actor,
      action: "account.mfa.recovery-codes.generated",
      resourceType: "mfa",
      resourceId: userId,
      metadata: { count: codes.length },
    });

    await this.notifications?.securityEvent(userId, {
      action: "mfa.recovery-codes.generated",
      summary:
        "New two-factor recovery codes were generated. Any previous recovery codes no longer work.",
      dedupeKey: `${userId}:${this.now()}`,
    });

    return { codes, remaining: codes.length };
  }

  /**
   * Consume a recovery code and remove the authenticator factors. The caller
   * must already hold an authenticated (aal1) session; the recovery code is the
   * second factor for this recovery path.
   */
  async consumeRecoveryCode(
    userId: string,
    code: string,
    actor: MfaAuditContext,
  ): Promise<MfaRecoveryResponse> {
    const codes = await this.store.listUnusedRecoveryCodes(userId);

    for (const candidate of codes) {
      if (!verifyRecoveryCode(code, candidate.codeHash)) continue;

      const consumed = await this.store.consumeRecoveryCode(userId, candidate.id);
      if (!consumed) continue; // Another request won the race.

      const factorsDeleted = await this.deleteAllFactors(userId);
      await this.store.deleteRecoveryCodes(userId);

      await this.store.audit({
        ...actor,
        action: "account.mfa.recovery-used",
        resourceType: "mfa",
        resourceId: userId,
        metadata: { factorsDeleted },
      });

      await this.notifications?.securityEvent(userId, {
        action: "mfa.recovery-used",
        summary:
          "A backup recovery code was used and two-step verification was removed. Set up your authenticator again as soon as possible.",
        dedupeKey: `${userId}:${this.now()}`,
        metadata: { factorsDeleted },
      });

      return { recovered: true, factorsDeleted };
    }

    await this.store.audit({
      ...actor,
      action: "account.mfa.recovery-failed",
      resourceType: "mfa",
      resourceId: userId,
      metadata: {},
    });

    return { recovered: false, factorsDeleted: 0 };
  }

  async disable(
    userId: string,
    actor: MfaAuditContext,
  ): Promise<{ disabled: boolean; factorsDeleted: number }> {
    const factorsDeleted = await this.deleteAllFactors(userId);
    await this.store.deleteRecoveryCodes(userId);

    await this.store.audit({
      ...actor,
      action: "account.mfa.disabled",
      resourceType: "mfa",
      resourceId: userId,
      metadata: { factorsDeleted },
    });

    await this.notifications?.securityEvent(userId, {
      action: "mfa.disabled",
      summary:
        "Two-step verification was turned off for your SHONAX account. If you did not do this, secure your account immediately.",
      dedupeKey: `${userId}:${this.now()}`,
      metadata: { factorsDeleted },
    });

    return { disabled: true, factorsDeleted };
  }

  private async deleteAllFactors(userId: string): Promise<number> {
    const admin = this.requireAdmin();
    const factors = await this.factors(userId);
    let deleted = 0;

    for (const factor of factors) {
      if (factor.type !== "totp" && factor.type !== "recovery_code") continue;
      try {
        await admin.deleteMfaFactor(userId, factor.id);
        deleted += 1;
      } catch (error) {
        this.logger.error(
          { err: error, userId, factorId: factor.id },
          "MFA factor deletion failed",
        );
        throw ApiError.unavailable(
          "We couldn't remove your authenticator. Your recovery codes were not changed — please try again.",
        );
      }
    }

    return deleted;
  }
}
