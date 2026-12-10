/**
 * Shared webhook handling (not connected).
 *
 * TODO: verify provider signatures server-side, enforce idempotency,
 * and dispatch verified events to payment/settlement handlers.
 * No webhook endpoints are active in this foundation.
 */
export type WebhookHandlerStatus = {
  configured: false;
};

export function getWebhookHandlerStatus(): WebhookHandlerStatus {
  return { configured: false };
}
