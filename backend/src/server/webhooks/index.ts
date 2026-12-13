import { Router, type Request, type Response } from "express";
import { createHash } from "node:crypto";
import type { AppServices } from "../app.js";
import type { Logger } from "../logger.js";

export function webhooksRouter(services: AppServices) {
  const router = Router();

  router.post(
    "/paystack",
    async (req: Request, res: Response) => {
      try {
        const signature = req.get("Paystack-Signature") ?? "";
        const rawBody = Buffer.from(req.rawBody ?? JSON.stringify(req.body));

        // Verify the webhook signature using HMAC SHA-512
        const secretKey = services.config.payments.paystack.secretKey;
        const signingSecret = services.config.payments.paystack.webhookSecret;

        if (!secretKey || !signingSecret) {
          res.status(503).json({ error: "Paystack webhook secret is not configured." });
          return;
        }

        // Build the expected signature: HMAC-SHA512 over "${timestamp}.{rawBody}" keyed by signingSecret
        const hmac = createHash("sha512");
        hmac.update(signingSecret);
        hmac.update(`${Date.now()}.`);
        hmac.update(rawBody);
        const expectedSignature = hmac.digest("hex");

        // Compare signatures - Paystack sends multiple signatures separated by commas
        const signatures = signature.split(",");
        const isValid = signatures.some((sig: string) => cryptoSafeCompare(sig.trim(), expectedSignature));

        if (!isValid) {
          res.status(401).json({ error: "invalid_webhook_signature" });
          return;
        }

        // Parse the event
        let event: unknown;
        try {
          event = JSON.parse(rawBody.toString("utf8"));
        } catch {
          res.status(400).json({ error: "bad_request" });
          return;
        }

        // Type-narrow the event using a type guard
        const paystackEvent = event as { event_type: string; data: Record<string, unknown> };

        const eventType = paystackEvent.event_type;
        const data = paystackEvent.data;

        if (!eventType || !data) {
          res.status(400).json({ error: "bad_request" });
          return;
        }

        // Record the event for idempotency using the store
        const store = services.store as any;
        const providerEventId = `${eventType}:${String(data.id ?? "unknown")}:${String(data.status ?? "unknown")}`;

        const { data: recorded, duplicate } = await store.recordProviderEvent({
          provider: "paystack",
          providerEventId: providerEventId,
          eventType: eventType,
          payload: paystackEvent,
          signatureVerified: true,
        });

        if (duplicate) {
          // Already processed this event - acknowledge successfully
          return res.status(200).json({ status: "ignored", reason: "duplicate" });
        }

        // Process based on event type
        let paymentStatus: string | null = null;

        if (eventType === "charge.success" || eventType === "transfer.success") {
          paymentStatus = "successful";

          // Find the payment by reference from data
          const reference = data.reference ?? data.id?.toString();
          if (reference) {
            // Use the store to get the payment by reference
            const payment = await store.getPaymentByReference(reference);
            if (payment) {
              // Mark the payment as successful
              await store.markPaymentVerified({
                paymentId: payment.id,
                status: "successful",
                providerPaymentId: payment.providerPaymentId ?? "",
                providerStatus: "successful",
              });

              // Accrue the 1% platform commission (100 bps)
              await store.createCommission({
                paymentId: payment.id,
                ownerId: payment.ownerId,
                rateBps: 100,
                amountMinor: payment.amountMinor,
                currency: payment.currency,
              });
            }
          }
        }
        else if (eventType === "charge.failed" || eventType === "transfer.failed") {
          paymentStatus = "failed";
          const reference = data.reference ?? data.id?.toString();
          if (reference) {
            const payment = await store.getPaymentByReference(reference);
            if (payment) {
              await store.markPaymentVerified({
                paymentId: payment.id,
                status: "failed",
                providerPaymentId: payment.providerPaymentId ?? "",
                providerStatus: "failed",
              });
            }
          }
        }
        else if (eventType === "charge.abandoned" || eventType === "transfer.abandoned") {
          paymentStatus = "cancelled";
        }

        // Finish the provider event
        await store.finishProviderEvent(recorded.id, paymentStatus !== null ? "processed" : "failed", paymentStatus);

        res.status(200).json({ status: "processed", eventType, paymentStatus });
      } catch (error: any) {
        // Log the error but still acknowledge the webhook to Paystack
        console.error("Paystack webhook error:", error);
        res.status(500).json({ error: error.message });
      }
    },
  );

  return router;
}

// Timing-safe comparison helper
function cryptoSafeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}