import { calculateCommissionMinor } from "./commission.js";

/**
 * Paystack processing-fee schedule for one charge currency.
 *
 * How the customer-paid fee actually works: Paystack's `bearer` parameter
 * only chooses between the main account and the subaccount -- there is no
 * "customer" bearer. Paystack's dashboard setting "Pass fees to customers"
 * (Settings -> Preferences) is what adds the fee to the customer's total at
 * checkout. SHONAX therefore initializes the merchant amount unchanged and
 * never adds a fee of its own.
 *
 * This module only:
 *   - estimates the fee for display/reconciliation (documented schedules);
 *   - models the expected 1%/99% split of the merchant amount.
 *
 * It is never used to increase the amount sent to Paystack. The actual fee and
 * the fee-inclusive customer charge are captured from verification instead.
 *
 * Values are integer minor units. Percentages are basis points (150 = 1.5%).
 */
export type ProcessingFeeSchedule = {
  /** Percentage component, in basis points. */
  percentBps: number;
  /** Flat component in minor units (waived below the threshold). */
  fixedMinor: number;
  /** Maximum fee in minor units, or null when uncapped. */
  capMinor: number | null;
  /** The flat component is waived below this amount (0 = never waived). */
  waiverBelowMinor: number;
};

/**
 * Documented Paystack Nigeria local-card pricing (fetched from
 * paystack.com/pricing): 1.5% + NGN 100, NGN 100 waived under NGN 2,500,
 * capped at NGN 2,000. Other currencies are configured explicitly through
 * PAYSTACK_FEE_SCHEDULE because their published pricing differs.
 */
export const DEFAULT_PROCESSING_FEE_SCHEDULES: Readonly<
  Record<string, ProcessingFeeSchedule>
> = {
  NGN: {
    // All values are kobo (NGN minor units): ₦100 = 10,000 kobo,
    // ₦2,000 = 200,000 kobo, ₦2,500 = 250,000 kobo.
    percentBps: 150,
    fixedMinor: 10_000,
    capMinor: 200_000,
    waiverBelowMinor: 250_000,
  },
};

/**
 * Estimated provider fee for a charged amount.
 *
 * The percentage part is rounded up so the estimate never under-charges the
 * customer by a subunit. The provider's actual fee is recorded at
 * verification and reconciled separately.
 */
export function calculateProcessingFeeMinor(
  chargedMinor: number,
  schedule: ProcessingFeeSchedule,
): number {
  if (!Number.isInteger(chargedMinor) || chargedMinor < 0) {
    throw new Error("chargedMinor must be a non-negative integer.");
  }
  if (chargedMinor === 0) return 0;

  const percent = Math.ceil((chargedMinor * schedule.percentBps) / 10_000);
  const fixed =
    schedule.waiverBelowMinor > 0 &&
    chargedMinor < schedule.waiverBelowMinor
      ? 0
      : schedule.fixedMinor;
  const fee = percent + fixed;

  return schedule.capMinor === null ? fee : Math.min(fee, schedule.capMinor);
}

/**
 * Find the amount the customer must pay so that, after the provider fee, the
 * merchant amount is exactly `netAmountMinor`.
 *
 * The fee depends on the charged amount, so this solves
 * `charged = net + fee(charged)` by monotone iteration. Starting from the net
 * amount and only ever increasing converges because the fee is non-decreasing
 * and capped.
 */
export function grossUpForProcessingFee(
  netAmountMinor: number,
  schedule: ProcessingFeeSchedule,
): { chargedMinor: number; feeMinor: number } {
  if (!Number.isInteger(netAmountMinor) || netAmountMinor <= 0) {
    throw new Error("netAmountMinor must be a positive integer.");
  }

  let chargedMinor = netAmountMinor;
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const feeMinor = calculateProcessingFeeMinor(chargedMinor, schedule);
    const next = netAmountMinor + feeMinor;
    if (next === chargedMinor) {
      return { chargedMinor, feeMinor };
    }
    // Monotone: never move down, so a rounding step cannot loop forever.
    chargedMinor = Math.max(chargedMinor, next);
  }

  return {
    chargedMinor,
    feeMinor: calculateProcessingFeeMinor(chargedMinor, schedule),
  };
}

export type ChargeSplit = {
  /** 1% (configurable) platform commission on the merchant amount. */
  commissionMinor: number;
  /** 99% merchant settlement share of the merchant amount. */
  merchantMinor: number;
  /** Flat amount kept by the main account: commission + processing fee. */
  transactionChargeMinor: number;
};

/**
 * Split a charge so the merchant receives exactly 99% of the merchant amount
 * and SHONAX exactly 1%, while the customer-paid fee covers the provider fee.
 */
export function calculateChargeSplit(input: {
  netAmountMinor: number;
  chargedMinor: number;
  feeMinor: number;
  commissionRateBps: number;
}): ChargeSplit {
  const commissionMinor = calculateCommissionMinor(
    input.netAmountMinor,
    input.commissionRateBps,
  );
  const merchantMinor = input.netAmountMinor - commissionMinor;
  const transactionChargeMinor = commissionMinor + input.feeMinor;

  if (transactionChargeMinor >= input.chargedMinor) {
    throw new Error(
      "The processing fee and commission must be smaller than the charged amount.",
    );
  }

  return { commissionMinor, merchantMinor, transactionChargeMinor };
}
