import { randomBytes, randomUUID } from "node:crypto";

/**
 * Paystack only accepts alphanumeric characters plus `-`, `.` and `=` in a
 * transaction reference, so the separator must not be `_`.
 */
export function generatePaymentReference(): string {
  return `shx-${Date.now().toString(36)}-${randomBytes(6).toString("hex")}`;
}

export function generatePaymentLinkCode(): string {
  return `lnk_${randomBytes(9).toString("base64url")}`;
}

export function generatePayoutReference(): string {
  return `pay_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
}
