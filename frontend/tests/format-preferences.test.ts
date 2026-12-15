import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDashboardDate,
  formatDashboardDateTime,
  formatMinorCurrency,
  formatRelativeDate,
} from "../src/lib/dashboard/format";

test("currency display preference keeps the stored code authoritative", () => {
  const settings = {
    language: "en" as const,
    country: "US",
    currencyDisplay: "symbol" as const,
  };

  assert.equal(formatMinorCurrency(5000, "USD", settings), "US$50.00");
  assert.equal(
    formatMinorCurrency(5000, "USD", {
      ...settings,
      currencyDisplay: "code",
    }),
    "USD\u00a050.00",
  );
  // The record's own code is used, even when the account is in another region.
  // Naira is always shown as ₦, even with the "code" preference: the default
  // `en` locale otherwise renders it as the text "NGN".
  assert.equal(
    formatMinorCurrency(250000, "NGN", {
      language: "en",
      country: "GB",
      currencyDisplay: "code",
    }),
    "₦2,500.00",
  );
  assert.equal(
    formatMinorCurrency(250000, "NGN", {
      language: "en",
      country: "US",
      currencyDisplay: "symbol",
    }),
    "₦2,500.00",
  );
});

test("date format preference is applied exactly as labelled", () => {
  const value = "2026-12-13T12:30:00.000Z";

  assert.equal(
    formatDashboardDate(value, {
      language: "en",
      country: "GB",
      timezone: "UTC",
      dateFormat: "DD/MM/YYYY",
    }),
    "13/12/2026",
  );
  assert.equal(
    formatDashboardDate(value, {
      language: "en",
      country: "US",
      timezone: "UTC",
      dateFormat: "MM/DD/YYYY",
    }),
    "12/13/2026",
  );
  assert.equal(
    formatDashboardDate(value, {
      language: "en",
      country: "SE",
      timezone: "UTC",
      dateFormat: "YYYY-MM-DD",
    }),
    "2026-12-13",
  );
});

test("account time zone changes the rendered day and time", () => {
  const nearMidnight = "2026-12-13T23:30:00.000Z";

  assert.equal(
    formatDashboardDate(nearMidnight, {
      language: "en",
      country: "NG",
      timezone: "Africa/Lagos",
      dateFormat: "DD/MM/YYYY",
    }),
    "14/12/2026",
  );

  assert.equal(
    formatDashboardDateTime(nearMidnight, {
      language: "en",
      country: "NG",
      timezone: "Africa/Lagos",
      dateFormat: "DD/MM/YYYY",
    }),
    "14/12/2026, 0:30",
  );

  const now = new Date("2026-12-14T00:30:00.000Z");
  assert.equal(
    formatRelativeDate("2026-12-13T23:30:00.000Z", now, {
      language: "en",
      country: "NG",
      timezone: "Africa/Lagos",
    }),
    "Today",
  );
});

test("invalid or missing preferences keep deterministic defaults", () => {
  assert.equal(formatDashboardDate("2026-12-13T12:30:00.000Z"), "13 Dec 2026");
  assert.equal(
    formatDashboardDate("2026-12-13T12:30:00.000Z", {
      language: "en",
      country: "GB",
      timezone: "Not/AZone",
      dateFormat: "DD/MM/YYYY",
    }),
    "13/12/2026",
  );
  assert.equal(formatMinorCurrency(5000, "USD"), "US$50.00");
  assert.equal(formatMinorCurrency(5000, "NGN"), "₦50.00");
  assert.equal(formatDashboardDate("not-a-date"), "—");
});
