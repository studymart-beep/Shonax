/**
 * Shared commission calculation logic (not connected).
 *
 * TODO: define commission rules and calculate commissions from verified
 * payment records on the server. No rates or financial data are seeded.
 */
export type CommissionConfig = {
  configured: false;
};

export function getCommissionConfig(): CommissionConfig {
  return { configured: false };
}
