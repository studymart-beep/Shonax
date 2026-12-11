"use client";

import { useActionState } from "react";
import { createPaymentLinkAction } from "@/app/actions/payment-links";
import { initialPaymentLinkFormState } from "@/lib/dashboard/payment-link-form-state";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/form-field";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-xs text-accent-strong">
      {message}
    </p>
  );
}

export function PaymentLinkForm({ defaultCurrency = "USD" }: { defaultCurrency?: string }) {
  const [state, formAction, pending] = useActionState(
    createPaymentLinkAction,
    initialPaymentLinkFormState,
  );

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.status === "error" ? (
        <div aria-live="polite">
          <Notice tone="warning" title="Could not create payment link">
            {state.message}
          </Notice>
        </div>
      ) : null}

      <div>
        <TextField
          id="link-title"
          name="title"
          label="Payment title"
          placeholder="e.g. Design retainer — June"
          maxLength={160}
          required
          disabled={pending}
          aria-invalid={Boolean(state.fieldErrors.title)}
          aria-describedby={state.fieldErrors.title ? "link-title-error" : undefined}
        />
        <FieldError id="link-title-error" message={state.fieldErrors.title} />
      </div>

      <div>
        <label htmlFor="link-description" className="text-sm font-medium text-ink">
          Description (optional)
        </label>
        <textarea
          id="link-description"
          name="description"
          rows={3}
          maxLength={500}
          disabled={pending}
          placeholder="What is this collection for?"
          className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-60"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <TextField
            id="link-amount"
            name="amount"
            label="Amount"
            inputMode="decimal"
            placeholder="150.00"
            required
            disabled={pending}
            aria-invalid={Boolean(state.fieldErrors.amount)}
            aria-describedby={state.fieldErrors.amount ? "link-amount-error" : undefined}
          />
          <FieldError id="link-amount-error" message={state.fieldErrors.amount} />
        </div>

        <div>
          <TextField
            id="link-currency"
            name="currency"
            label="Currency"
            defaultValue={defaultCurrency}
            maxLength={3}
            required
            disabled={pending}
            aria-invalid={Boolean(state.fieldErrors.currency)}
            aria-describedby={
              state.fieldErrors.currency ? "link-currency-error" : undefined
            }
          />
          <FieldError id="link-currency-error" message={state.fieldErrors.currency} />
        </div>
      </div>

      <Notice tone="info" title="How this link works">
        Payment links can be created now and are stored in your account. Checkout
        stays unavailable until a payment provider is configured on the shared
        backend, and a payment is never marked successful from the browser.
      </Notice>

      <div className="border-t border-line pt-4">
        <button
          type="submit"
          disabled={pending}
          className={buttonClasses("primary", "md")}
        >
          {pending ? "Creating link…" : "Create payment link"}
        </button>
      </div>
    </form>
  );
}
