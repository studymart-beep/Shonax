/**
 * Shared settlement logic (not connected).
 *
 * TODO: compute and track settlements from verified ledger records.
 * No settlement data or financial figures are produced.
 */
export type SettlementStatus = {
  configured: false;
};

export function getSettlementStatus(): SettlementStatus {
  return { configured: false };
}
