import { normalizeEmail } from "../../validation/index.js";

/**
 * Registration attempt limiter.
 *
 * Registration is completed by Supabase Auth in the browser, so this limiter
 * is the app-level layer that keeps one person's repeated attempts from
 * consuming the shared Supabase sign-up / email quota that every user on the
 * project draws from.
 *
 * Identity rules:
 *  - the primary key is the normalized email address, so a cooldown applies to
 *    the offending identity, not to everyone;
 *  - the IP budget is a deliberately generous secondary abuse guard for
 *    automated account creation across many emails;
 *  - only allowed attempts consume budget. A blocked user's retries can never
 *    push a shared Wi-Fi network further over the limit.
 *
 * Counters are sliding windows and expire on their own. Counts are never
 * returned to callers; only an allow/deny decision and a retry delay.
 */
export type RegistrationLimitOptions = {
  emailLimit: number;
  emailWindowMs: number;
  ipLimit: number;
  ipWindowMs: number;
  /** Bound memory use under a flood of distinct emails/IPs. */
  maxEntries?: number;
};

export type RegistrationLimitDecision =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

export class RegistrationLimiter {
  private readonly options: Required<RegistrationLimitOptions>;
  private readonly emailAttempts = new Map<string, number[]>();
  private readonly ipAttempts = new Map<string, number[]>();

  constructor(options: RegistrationLimitOptions) {
    this.options = { maxEntries: 10_000, ...options };
  }

  check(
    email: string,
    ip: string | null,
    now = Date.now(),
  ): RegistrationLimitDecision {
    const emailKey = normalizeEmail(email);
    if (!emailKey) {
      return { allowed: false, retryAfterSeconds: 60 };
    }

    const emailHits = this.recent(
      this.emailAttempts.get(emailKey),
      now,
      this.options.emailWindowMs,
    );
    if (emailHits.length >= this.options.emailLimit) {
      return {
        allowed: false,
        retryAfterSeconds: secondsUntil(
          emailHits[0]!,
          now,
          this.options.emailWindowMs,
        ),
      };
    }

    const ipKey = ip?.trim() || null;
    const ipHits = ipKey
      ? this.recent(this.ipAttempts.get(ipKey), now, this.options.ipWindowMs)
      : [];
    if (ipKey && ipHits.length >= this.options.ipLimit) {
      return {
        allowed: false,
        retryAfterSeconds: secondsUntil(
          ipHits[0]!,
          now,
          this.options.ipWindowMs,
        ),
      };
    }

    // Only an allowed attempt consumes budget.
    emailHits.push(now);
    this.emailAttempts.set(emailKey, emailHits);
    if (ipKey) {
      ipHits.push(now);
      this.ipAttempts.set(ipKey, ipHits);
    }
    this.evict();

    return { allowed: true };
  }

  private recent(
    hits: number[] | undefined,
    now: number,
    windowMs: number,
  ): number[] {
    if (!hits) return [];
    return hits.filter((time) => time <= now && now - time < windowMs);
  }

  private evict(): void {
    for (const map of [this.emailAttempts, this.ipAttempts]) {
      while (map.size > this.options.maxEntries) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) break;
        map.delete(oldest);
      }
    }
  }
}

function secondsUntil(
  oldestHit: number,
  now: number,
  windowMs: number,
): number {
  return Math.max(1, Math.ceil((oldestHit + windowMs - now) / 1000));
}
