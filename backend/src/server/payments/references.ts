import { randomBytes, randomUUID } from "node:crypto";

export function generatePaymentReference(): string {
  return `shx_${Date.now().toString(36)}_${randomBytes(6).toString("hex")}`;
}

export function generatePaymentLinkCode(): string {
  return `lnk_${randomBytes(9).toString("base64url")}`;
}

export function generatePayoutReference(): string {
  return `pay_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
}
