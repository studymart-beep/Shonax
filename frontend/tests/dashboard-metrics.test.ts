import test from "node:test";
import assert from "node:assert/strict";
import {
  bucketByDay,
  eligibleAttemptCount,
  resolveSalesPeriod,
  seriesForPeriod,
  successRatePercent,
} from "../src/lib/dashboard/metrics";
import {
  formatRelativeDate,
  minorToMajorInput,
} from "../src/lib/dashboard/format";
import { EMPTY_REVENUE_SERIES } from "../src/lib/dashboard/payments";

test("success rate uses successful + pending + failed as the denominator", () => {
  assert.equal(
    successRatePercent({ successfulCount: 90, pendingCount: 5, failedCount: 5 }),
    90,
  );
  assert.ok(
    Math.abs(
      (successRatePercent({ successfulCount: 1, pendingCount: 1, failedCount: 1 }) ?? 0) -
        100 / 3,
    ) < 1e-9,
  );
  assert.equal(
    eligibleAttemptCount({ successfulCount: 90, pendingCount: 5, failedCount: 5 }),
    100,
  );
});

test("success rate is null (shown as —) when there are no attempts", () => {
  assert.equal(
    successRatePercent({ successfulCount: 0, pendingCount: 0, failedCount: 0 }),
    null,
  );
});

test("sales period resolution defaults to 30 days and rejects junk", () => {
  assert.equal(resolveSalesPeriod("7d"), "7d");
  assert.equal(resolveSalesPeriod("12m"), "12m");
  assert.equal(resolveSalesPeriod(undefined), "30d");
  assert.equal(resolveSalesPeriod("garbage"), "30d");
  assert.equal(resolveSalesPeriod(["12w"]), "12w");
});

test("seriesForPeriod slices the trailing 7 daily buckets for 7d", () => {
  const daily = Array.from({ length: 30 }, (_, index) => ({
    periodStart: new Date(Date.UTC(2026, 11, index + 1)).toISOString(),
    amountMinor: index * 100,
  }));
  const series = { ...EMPTY_REVENUE_SERIES, daily };
  const week = seriesForPeriod(series, "7d");
  assert.equal(week.range, "daily");
  assert.equal(week.points.length, 7);
  assert.equal(week.points[0].amountMinor, 2300);
  assert.equal(seriesForPeriod(series, "30d").points.length, 30);
  assert.equal(seriesForPeriod(series, "12w").range, "weekly");
  assert.equal(seriesForPeriod(series, "12m").range, "monthly");
});

test("bucketByDay groups payments into trailing UTC days ending at the latest payment", () => {
  const buckets = bucketByDay(
    [
      { createdAt: "2026-12-10T10:00:00.000Z", amountMinor: 1000 },
      { createdAt: "2026-12-10T22:00:00.000Z", amountMinor: 500 },
      { createdAt: "2026-12-08T09:00:00.000Z", amountMinor: 250 },
      { createdAt: "2026-11-01T09:00:00.000Z", amountMinor: 999 }, // outside window
    ],
    7,
  );
  assert.equal(buckets.length, 7);
  assert.equal(buckets[6].date, "2026-12-10");
  assert.equal(buckets[6].count, 2);
  assert.equal(buckets[6].amountMinor, 1500);
  assert.equal(buckets[4].date, "2026-12-08");
  assert.equal(buckets[4].count, 1);
  assert.equal(bucketByDay([]).length, 0);
});

test("relative dates label today/yesterday and fall back to absolute dates", () => {
  const now = new Date("2026-12-13T15:00:00.000Z");
  assert.equal(formatRelativeDate("2026-12-13T01:00:00.000Z", now), "Today");
  assert.equal(formatRelativeDate("2026-12-12T23:00:00.000Z", now), "Yesterday");
  assert.equal(formatRelativeDate("2026-12-10T00:00:00.000Z", now), "3 days ago");
  assert.match(formatRelativeDate("2026-01-01T00:00:00.000Z", now), /Jan/);
  assert.equal(formatRelativeDate("not-a-date", now), "—");
});

test("minorToMajorInput respects currency exponents", () => {
  assert.equal(minorToMajorInput(25000, "NGN"), "250.00");
  assert.equal(minorToMajorInput(500, "JPY"), "500");
  assert.equal(minorToMajorInput(1234, "KWD"), "1.234");
});
