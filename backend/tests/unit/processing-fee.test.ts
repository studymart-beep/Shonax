import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PROCESSING_FEE_SCHEDULES,
  calculateChargeSplit,
  calculateProcessingFeeMinor,
  grossUpForProcessingFee,
} from "../../src/server/payments/processing-fee.js";

const ngn = DEFAULT_PROCESSING_FEE_SCHEDULES.NGN!;

test("the documented NGN schedule is 1.5% + NGN 100, waived under NGN 2,500, capped at NGN 2,000", () => {
  // All amounts are kobo: NGN 2,500 = 250,000.
  // Under the waiver threshold: percentage only.
  assert.equal(calculateProcessingFeeMinor(1_000, ngn), 15);
  assert.equal(calculateProcessingFeeMinor(249_999, ngn), 3_750);
  // At the threshold the flat NGN 100 (10,000 kobo) applies.
  assert.equal(calculateProcessingFeeMinor(250_000, ngn), 13_750);
  // NGN 100 charge is below the waiver threshold: 1.5% only (150 kobo).
  assert.equal(calculateProcessingFeeMinor(10_000, ngn), 150);
  // NGN 2,500 charge: 1.5% (3,750 kobo) + NGN 100 (10,000 kobo).
  assert.equal(calculateProcessingFeeMinor(250_000, ngn), 13_750);
  // Capped at NGN 2,000 = 200,000 kobo.
  assert.equal(calculateProcessingFeeMinor(100_000_000, ngn), 200_000);
});

test("the fee is rounded up so the customer never underpays by a subunit", () => {
  // 1.5% of 333 is 4.995 -> 5, not 4.
  assert.equal(calculateProcessingFeeMinor(333, ngn), 5);
});

test("gross-up makes the customer pay the fee exactly, including at the cap", () => {
  // NGN 1,000: documented inverse fee (matches the published NGN 10,253.81
  // example at NGN 10,000).
  const gross = grossUpForProcessingFee(100_000, ngn);
  assert.equal(gross.chargedMinor, 101_523);
  assert.equal(gross.feeMinor, 1_523);
  assert.equal(
    calculateProcessingFeeMinor(gross.chargedMinor, ngn),
    gross.feeMinor,
  );

  // NGN 10,000 example from the documented fee formula.
  const tenThousand = grossUpForProcessingFee(1_000_000, ngn);
  assert.equal(tenThousand.chargedMinor, 1_025_381);
  assert.equal(tenThousand.feeMinor, 25_381);

  const capped = grossUpForProcessingFee(50_000_000, ngn);
  assert.equal(capped.feeMinor, 200_000);
  assert.equal(capped.chargedMinor, 50_200_000);

  // Below the flat-fee waiver threshold only the percentage applies.
  const small = grossUpForProcessingFee(1_000, ngn);
  assert.equal(small.chargedMinor, 1_016);
  assert.equal(small.feeMinor, 16);
});

test("the split gives the merchant 99% and SHONAX 1% of the merchant amount", () => {
  const netAmountMinor = 100_000;
  const { chargedMinor, feeMinor } = grossUpForProcessingFee(
    netAmountMinor,
    ngn,
  );
  const split = calculateChargeSplit({
    netAmountMinor,
    chargedMinor,
    feeMinor,
    commissionRateBps: 100,
  });

  assert.equal(split.commissionMinor, 1_000);
  assert.equal(split.merchantMinor, 99_000);
  // The main account's flat share covers the fee Paystack deducts from it.
  assert.equal(split.transactionChargeMinor, feeMinor + 1_000);
  assert.equal(chargedMinor - split.transactionChargeMinor, 99_000);
});

test("commission never exceeds the configured rate because of rounding", () => {
  const split = calculateChargeSplit({
    netAmountMinor: 9_999,
    chargedMinor: 10_500,
    feeMinor: 200,
    commissionRateBps: 100,
  });
  assert.equal(split.commissionMinor, 99);
  assert.equal(split.merchantMinor, 9_900);
});

test("invalid amounts and impossible splits are rejected", () => {
  assert.throws(() => calculateProcessingFeeMinor(-1, ngn));
  assert.throws(() => grossUpForProcessingFee(0, ngn));
  assert.throws(() =>
    calculateChargeSplit({
      netAmountMinor: 1_000,
      chargedMinor: 1_050,
      feeMinor: 50,
      commissionRateBps: 10_000,
    }),
  );
});
