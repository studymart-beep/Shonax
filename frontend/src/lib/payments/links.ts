import type { PaymentLinkStatus } from "@shonax/backend/contracts";
import { buildPublicPayUrl, buildPublicSlugUrl } from "../site-url";

/**
 * Build the shareable checkout URL without duplicating slashes.
 *
 * A link with a branded slug uses `/p/<slug>`; older links keep their
 * original `/pay/<code>` URL so previously shared links stay valid.
 */
export function buildPaymentLinkUrl(
  siteUrl: string | null | undefined,
  link: string | { code: string; slug?: string | null },
): string | null {
  if (typeof link === "string") {
    return buildPublicPayUrl(siteUrl, link);
  }
  if (link.slug?.trim()) {
    return buildPublicSlugUrl(siteUrl, link.slug.trim());
  }
  return buildPublicPayUrl(siteUrl, link.code);
}

export function paymentLinkStatusLabel(status: PaymentLinkStatus): string {
  if (status === "active") return "Active";
  if (status === "expired") return "Expired";
  return "Disabled";
}

/**
 * Expiry is chosen by DATE only. A newly selected date expires at the end of
 * that calendar day in the merchant's account time zone (23:59:59.999), so
 * the rule is identical on every device and does not depend on a browser time
 * picker or the viewer's device time zone.
 */
export const EXPIRY_HOUR = 23;
export const EXPIRY_MINUTE = 59;
export const EXPIRY_SECOND = 59;
export const EXPIRY_MILLISECOND = 999;

type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function zonedFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

function validTimeZone(timeZone: string): string {
  try {
    zonedFormatter(timeZone).format(new Date());
    return timeZone;
  } catch {
    return "UTC";
  }
}

/** Wall-clock parts of an instant in the given time zone. */
function zonedWallClock(instantMs: number, timeZone: string): WallClock {
  const parts = zonedFormatter(timeZone).formatToParts(new Date(instantMs));
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/**
 * Convert a wall-clock time in a time zone to a UTC instant.
 *
 * Starts from the naive UTC value and corrects by the difference between the
 * desired wall clock and the actual wall clock at that instant. Two passes
 * settle ordinary offsets and DST transitions without a date library.
 */
function wallClockToUtc(
  wall: WallClock,
  millisecond: number,
  timeZone: string,
): number {
  const target = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
    millisecond,
  );
  let guess = target;

  for (let pass = 0; pass < 3; pass += 1) {
    const actual = zonedWallClock(guess, timeZone);
    const actualMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
      millisecond,
    );
    const difference = target - actualMs;
    if (difference === 0) break;
    guess += difference;
  }

  return guess;
}

/** ISO timestamp -> `yyyy-mm-dd` for a date input, in the account time zone. */
export function isoToDateInput(
  value: string | null,
  timeZone = "UTC",
): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const wall = zonedWallClock(date.getTime(), validTimeZone(timeZone));
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`;
}

/**
 * Parse a date-only input into an end-of-day expiry in the account time zone.
 * Empty means no expiry.
 */
export function dateInputToExpiryIso(
  value: string,
  timeZone = "UTC",
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;

  const [year, month, day] = trimmed.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const zone = validTimeZone(timeZone);
  const instant = wallClockToUtc(
    {
      year,
      month,
      day,
      hour: EXPIRY_HOUR,
      minute: EXPIRY_MINUTE,
      second: EXPIRY_SECOND,
    },
    EXPIRY_MILLISECOND,
    zone,
  );

  // Reject impossible dates such as 2026-02-31 and DST gaps that do not
  // resolve back to the selected calendar day.
  const resolved = zonedWallClock(instant, zone);
  if (
    resolved.year !== year ||
    resolved.month !== month ||
    resolved.day !== day
  ) {
    return null;
  }

  return new Date(instant).toISOString();
}

/**
 * Resolve a submitted date without damaging an existing expiry: when the
 * merchant did not change the date (as seen in their time zone), the stored
 * timestamp including its original time is kept exactly. Only a genuinely new
 * date uses the end-of-day rule.
 */
export function resolveExpiryIso(
  dateValue: string,
  originalIso: string | null,
  timeZone = "UTC",
): string | null {
  if (
    originalIso &&
    isoToDateInput(originalIso, timeZone) === dateValue.trim()
  ) {
    return originalIso;
  }
  return dateInputToExpiryIso(dateValue, timeZone);
}

export function truncateMiddle(value: string, max = 48): string {
  if (value.length <= max) return value;
  const side = Math.floor((max - 1) / 2);
  return `${value.slice(0, side)}…${value.slice(-side)}`;
}
