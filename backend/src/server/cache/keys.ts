import { createHash } from "node:crypto";

/** Short lifetimes for financial read models; writes also invalidate them. */
export const CACHE_TTL_SECONDS = {
  merchantDashboard: 20,
  merchantLinks: 20,
  merchantTransactions: 15,
  merchantPayouts: 10,
  adminSummary: 15,
  adminList: 15,
} as const;

/** Stable short fingerprint of a query/filter object for cache keys. */
export function cacheFingerprint(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(value ?? {}))
    .digest("hex")
    .slice(0, 16);
}

export const cacheKeys = {
  merchantDashboard: (ownerId: string, currency: string, range: string) =>
    `merchant:${ownerId}:dashboard:${currency}:${range}`,
  merchantDashboardSummary: (ownerId: string, currency: string) =>
    `merchant:${ownerId}:dashboard-summary:${currency}`,
  merchantLinks: (ownerId: string, fingerprint: string) =>
    `merchant:${ownerId}:links:${fingerprint}`,
  merchantTransactions: (ownerId: string, fingerprint: string) =>
    `merchant:${ownerId}:transactions:${fingerprint}`,
  merchantPayouts: (ownerId: string, fingerprint: string) =>
    `merchant:${ownerId}:payouts:${fingerprint}`,
  merchantPayoutSummary: (ownerId: string) =>
    `merchant:${ownerId}:payout-summary`,
  adminOverview: (currency: string) => `admin:overview:${currency}`,
  adminFinanceSummary: (currency: string) => `admin:finance:${currency}`,
  adminPaymentLinks: (fingerprint: string) => `admin:links:${fingerprint}`,
  adminPayouts: (fingerprint: string) => `admin:payouts:${fingerprint}`,
  adminPayoutSummary: (currency: string) => `admin:payout-summary:${currency}`,
} as const;
