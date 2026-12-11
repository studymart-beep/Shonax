"use client";

import { useRef, useState } from "react";
import type { CheckoutInitialization } from "@shonax/backend/contracts";
import { publicApiFetch } from "@/lib/api/public-client";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/form-field";

type CheckoutState =
  | { status: "idle" }
  | { status: "submitting" }
  | { status: "error"; message: string }
  | { status: "started"; reference: string; checkoutUrl: string | null };

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Guest checkout form.
 *
 * This form never reports a completed payment. It only starts a checkout with
 * the shared backend, which returns a verified provider redirect URL. A payment
 * is considered successful only after the provider confirms it server-to-server.
 */
export function GuestCheckoutForm({
  linkCode,
  checkoutAvailable,
  providerMessage,
}: {
  linkCode: string;
  checkoutAvailable: boolean;
  providerMessage?: string;
}) {
  const idempotencyKey = useRef<string | null>(null);
  const [state, setState] = useState<CheckoutState>({ status: "idle" });

  function key(): string {
    if (!idempotencyKey.current) {
      idempotencyKey.current = createIdempotencyKey();
    }
    return idempotencyKey.current;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checkoutAvailable || state.status === "submitting") return;

    const form = new FormData(event.currentTarget);
    setState({ status: "submitting" });

    const result = await publicApiFetch<CheckoutInitialization>(
      `/api/v1/public/payment-links/${encodeURIComponent(linkCode)}/checkout`,
      {
        body: {
          name: String(form.get("name") ?? "").trim(),
          email: String(form.get("email") ?? "").trim(),
          phone: String(form.get("phone") ?? "").trim() || undefined,
        },
        headers: { "Idempotency-Key": key() },
      },
    );

    if (!result.ok) {
      setState({ status: "error", message: result.message });
      return;
    }

    if (result.data.checkoutUrl) {
      setState({
        status: "started",
        reference: result.data.reference,
        checkoutUrl: result.data.checkoutUrl,
      });
      window.location.assign(result.data.checkoutUrl);
      return;
    }

    // No provider redirect was returned. The payment stays pending; it is not
    // shown as paid and no amount has been captured from this browser.
    setState({
      status: "started",
      reference: result.data.reference,
      checkoutUrl: null,
    });
  }

  if (!checkoutAvailable) {
    return (
      <Notice tone="warning" title="Online checkout is not available yet">
        {providerMessage ??
          "This payment link can be viewed, but card checkout is not enabled on this deployment. No amount has been charged."}
      </Notice>
    );
  }

  if (state.status === "started" && !state.checkoutUrl) {
    return (
      <Notice tone="info" title="Payment started — awaiting provider confirmation">
        Payment reference{" "}
        <span className="font-mono text-xs text-ink">{state.reference}</span> has
        been created and is pending. SHONAX will only show it as paid after
        verified provider confirmation. Keep this reference for support.
      </Notice>
    );
  }

  return (
    <form className="mt-6 space-y-5" onSubmit={handleSubmit} noValidate>
      {state.status === "error" ? (
        <div aria-live="polite">
          <Notice tone="warning" title="Checkout could not start">
            {state.message}
          </Notice>
        </div>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="pay-name"
          name="name"
          label="Full name"
          placeholder="Your full name"
          autoComplete="name"
          maxLength={120}
          required
          disabled={state.status === "submitting"}
        />
        <TextField
          id="pay-email"
          name="email"
          type="email"
          label="Email address"
          placeholder="you@example.com"
          autoComplete="email"
          maxLength={254}
          required
          disabled={state.status === "submitting"}
        />
      </div>
      <TextField
        id="pay-phone"
        name="phone"
        type="tel"
        label="Phone number (optional)"
        placeholder="Your phone number"
        autoComplete="tel"
        maxLength={40}
        disabled={state.status === "submitting"}
      />

      <button
        type="submit"
        disabled={state.status === "submitting"}
        className={buttonClasses("primary", "lg", "w-full")}
      >
        {state.status === "submitting"
          ? "Starting secure checkout…"
          : "Continue to secure payment"}
      </button>

      <p className="text-center text-xs leading-6 text-ink/60">
        You will be redirected to the payment provider to complete payment.
        SHONAX never stores your card details.
      </p>
    </form>
  );
}
