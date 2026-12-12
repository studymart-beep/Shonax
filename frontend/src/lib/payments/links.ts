import type { PaymentLinkStatus } from "@shonax/backend/contracts";

/** Build the public checkout URL without duplicating slashes. */
export function buildPaymentLinkUrl(
  siteUrl: string | null | undefined,
  code: string,
): string | null {
  const base = (siteUrl ?? "").trim().replace(/\/+$/, "");
  if (!base) return null;
  return `${base}/pay/${encodeURIComponent(code)}`;
}

export function paymentLinkStatusLabel(status: PaymentLinkStatus): string {
  if (status === "active") return "Active";
  if (status === "expired") return "Expired";
  return "Disabled";
}

/** ISO timestamp for a `datetime-local` input value, or null. */
export function isoToDateTimeLocal(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** Parse a `datetime-local` value into an ISO timestamp; empty means no expiry. */
export function dateTimeLocalToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function truncateMiddle(value: string, max = 48): string {
  if (value.length <= max) return value;
  const side = Math.floor((max - 1) / 2);
  return `${value.slice(0, side)}…${value.slice(-side)}`;
}
