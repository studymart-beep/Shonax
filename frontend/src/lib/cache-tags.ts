/**
 * Cache tags shared by cached dashboard reads and the server actions that
 * mutate the same data. `updateTag` in an action expires exactly the entries
 * that were tagged here, so the next navigation shows the saved value instead
 * of a stale cached page.
 */
export const CACHE_TAGS = {
  session: "session",
  profile: "profile",
  accountSettings: "account-settings",
  notifications: "notifications",
  paymentLinks: "payment-links",
  payments: "payments",
  payoutAccount: "payout-account",
  mfa: "mfa",
} as const;

export function paymentLinkTag(id: string): string {
  return `payment-link:${id}`;
}
