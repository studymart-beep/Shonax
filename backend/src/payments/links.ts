/**
 * Shared payment-link domain types and lookup boundary (not connected).
 *
 * TODO: fetch payment links from the database and enforce status/expiry rules.
 * No payment records are seeded and no provider is connected.
 */

export type PaymentLinkStatus = "active" | "disabled" | "expired";

export type PaymentLinkField = {
  id: string;
  label: string;
  type: "text" | "email" | "tel";
  required: boolean;
};

export type PaymentLinkBranding = {
  businessName: string;
  accentColor?: string;
  logoUrl?: string;
};

export type PaymentLink = {
  code: string;
  title: string;
  description?: string;
  amount: number;
  currency: string;
  status: PaymentLinkStatus;
  business: PaymentLinkBranding;
  customFields: PaymentLinkField[];
};

/**
 * Server-side lookup for a public payment link.
 *
 * Returns null until the database/provider layer is connected.
 * Callers must handle null as "link unavailable" (no fake data).
 */
export async function getPaymentLinkByCode(
  _code: string,
): Promise<PaymentLink | null> {
  return null;
}
