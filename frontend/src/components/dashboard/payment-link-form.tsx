"use client";

import { useActionState, useState } from "react";
import type { PaymentLink, PaymentLinkField } from "@shonax/backend/contracts";
import {
  createPaymentLinkAction,
  updatePaymentLinkAction,
} from "@/app/actions/payment-links";
import { initialPaymentLinkFormState } from "@/lib/dashboard/payment-link-form-state";
import { isoToDateTimeLocal } from "@/lib/payments/links";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/form-field";
import { PlusIcon, XIcon } from "@/components/ui/icons";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-xs text-accent-strong">
      {message}
    </p>
  );
}

export function PaymentLinkForm({
  defaultCurrency = "USD",
  link,
}: {
  defaultCurrency?: string;
  link?: PaymentLink;
}) {
  const isEdit = Boolean(link);
  const [state, formAction, pending] = useActionState(
    isEdit ? updatePaymentLinkAction : createPaymentLinkAction,
    initialPaymentLinkFormState,
  );
  const [customFields, setCustomFields] = useState<PaymentLinkField[]>(
    link?.customFields ?? [],
  );

  function addCustomField() {
    if (customFields.length >= 10) return;
    setCustomFields((current) => [
      ...current,
      {
        id: `field-${Date.now()}-${current.length}`,
        label: "",
        type: "text",
        required: false,
      },
    ]);
  }

  function updateCustomField(index: number, patch: Partial<PaymentLinkField>) {
    setCustomFields((current) =>
      current.map((field, position) =>
        position === index ? { ...field, ...patch } : field,
      ),
    );
  }

  function removeCustomField(index: number) {
    setCustomFields((current) =>
      current.filter((_field, position) => position !== index),
    );
  }

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {isEdit ? <input type="hidden" name="id" value={link!.id} /> : null}
      <input type="hidden" name="customFields" value={JSON.stringify(customFields)} />
      <input type="hidden" name="collectEmail" value="true" />

      {state.status === "error" ? (
        <div aria-live="polite">
          <Notice
            tone="warning"
            title={isEdit ? "Could not update payment link" : "Could not create payment link"}
          >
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
          defaultValue={link?.title}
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
          defaultValue={link?.description ?? ""}
          disabled={pending}
          placeholder="What is this collection for?"
          className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-60"
          aria-describedby={
            state.fieldErrors.description ? "link-description-error" : undefined
          }
        />
        <FieldError
          id="link-description-error"
          message={state.fieldErrors.description}
        />
      </div>

      <div>
        <TextField
          id="link-image"
          name="imageUrl"
          type="url"
          label="Cover image URL (optional)"
          placeholder="https://example.com/image.jpg"
          defaultValue={link?.imageUrl ?? ""}
          disabled={pending}
          aria-invalid={Boolean(state.fieldErrors.imageUrl)}
          aria-describedby={state.fieldErrors.imageUrl ? "link-image-error" : undefined}
        />
        <FieldError id="link-image-error" message={state.fieldErrors.imageUrl} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <TextField
            id="link-amount"
            name="amount"
            label="Amount"
            inputMode="decimal"
            placeholder="150.00"
            defaultValue={
              link
                ? (link.amountMinor / 100).toFixed(2)
                : undefined
            }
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
            label="Pricing currency"
            defaultValue={link?.currency ?? defaultCurrency}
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

      <div>
        <TextField
          id="link-expires"
          name="expiresAt"
          type="datetime-local"
          label="Expiry (optional)"
          defaultValue={isoToDateTimeLocal(link?.expiresAt ?? null)}
          disabled={pending}
          aria-invalid={Boolean(state.fieldErrors.expiresAt)}
          aria-describedby={state.fieldErrors.expiresAt ? "link-expires-error" : undefined}
        />
        <FieldError id="link-expires-error" message={state.fieldErrors.expiresAt} />
        <p className="mt-1.5 text-xs leading-6 text-ink/55">
          Expired links cannot create quotes or start checkout.
        </p>
      </div>

      <fieldset className="rounded-2xl border border-line bg-ivory/50 p-4">
        <legend className="px-1 text-sm font-semibold text-ink">
          Customer details to collect
        </legend>
        <div className="mt-2 space-y-3">
          <label className="flex items-start gap-3 text-sm text-ink/75">
            <input
              type="checkbox"
              name="collectName"
              defaultChecked={link?.collectName ?? true}
              disabled={pending}
              className="mt-0.5 h-4 w-4 rounded border-line text-brand focus:ring-brand"
            />
            <span>
              Full name
              <span className="block text-xs text-ink/55">
                Show a required name field at checkout.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm text-ink/75">
            <input
              type="checkbox"
              checked
              disabled
              className="mt-0.5 h-4 w-4 rounded border-line text-brand"
            />
            <span>
              Email address (always required)
              <span className="block text-xs text-ink/55">
                Used for the receipt and payment matching.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm text-ink/75">
            <input
              type="checkbox"
              name="collectPhone"
              defaultChecked={link?.collectPhone ?? false}
              disabled={pending}
              className="mt-0.5 h-4 w-4 rounded border-line text-brand focus:ring-brand"
            />
            <span>
              Phone number
              <span className="block text-xs text-ink/55">
                Show an optional or required phone field at checkout.
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      <fieldset className="rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <legend className="text-sm font-semibold text-ink">Custom fields</legend>
          <button
            type="button"
            onClick={addCustomField}
            disabled={pending || customFields.length >= 10}
            className={buttonClasses("secondary", "sm")}
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Add field
          </button>
        </div>
        <p className="mt-2 text-xs leading-6 text-ink/55">
          Extra details shown to the buyer. The shared backend validates up to
          ten fields.
        </p>
        <FieldError
          id="link-custom-fields-error"
          message={state.fieldErrors.customFields}
        />
        {customFields.length === 0 ? (
          <p className="mt-3 rounded-xl bg-ivory/70 px-3 py-2 text-xs text-ink/55">
            No custom fields.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {customFields.map((field, index) => (
              <li
                key={field.id}
                className="rounded-xl border border-line bg-ivory/40 p-3"
              >
                <div className="grid gap-3 sm:grid-cols-[1fr_120px_auto] sm:items-end">
                  <div>
                    <label
                      htmlFor={`custom-field-${index}`}
                      className="text-xs font-medium text-ink/70"
                    >
                      Label
                    </label>
                    <input
                      id={`custom-field-${index}`}
                      value={field.label}
                      onChange={(event) =>
                        updateCustomField(index, { label: event.target.value })
                      }
                      maxLength={80}
                      disabled={pending}
                      placeholder="e.g. Invoice number"
                      className="mt-1.5 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`custom-field-type-${index}`}
                      className="text-xs font-medium text-ink/70"
                    >
                      Type
                    </label>
                    <select
                      id={`custom-field-type-${index}`}
                      value={field.type}
                      onChange={(event) =>
                        updateCustomField(index, {
                          type: event.target.value as PaymentLinkField["type"],
                        })
                      }
                      disabled={pending}
                      className="mt-1.5 h-10 w-full rounded-lg border border-line bg-white px-2 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                    >
                      <option value="text">Text</option>
                      <option value="email">Email</option>
                      <option value="tel">Phone</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCustomField(index)}
                    disabled={pending}
                    aria-label={`Remove ${field.label || "custom field"}`}
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-line bg-white px-3 text-ink/60 hover:text-accent-strong"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
                <label className="mt-2 flex items-center gap-2 text-xs text-ink/70">
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={(event) =>
                      updateCustomField(index, { required: event.target.checked })
                    }
                    disabled={pending}
                    className="h-3.5 w-3.5 rounded border-line text-brand"
                  />
                  Required
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      {isEdit ? (
        <fieldset className="space-y-3 rounded-2xl border border-accent/30 bg-accent/[0.06] p-4">
          <legend className="px-1 text-sm font-semibold text-ink">Link status</legend>
          <label className="flex items-start gap-3 text-sm text-ink/75">
            <input
              type="checkbox"
              name="active"
              defaultChecked={link?.status === "active"}
              disabled={pending}
              className="mt-0.5 h-4 w-4 rounded border-line text-brand"
            />
            <span>
              Accept new payments
              <span className="block text-xs text-ink/55">
                Uncheck to disable checkout. Existing payment history is unchanged.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm text-ink/75">
            <input
              type="checkbox"
              name="confirmHistoricalImpact"
              disabled={pending}
              className="mt-0.5 h-4 w-4 rounded border-line text-brand"
            />
            <span>
              Apply amount or currency changes only to future payments
              <span className="block text-xs text-ink/55">
                Required if this link already has verified payments. Past payment
                rows are never rewritten.
              </span>
            </span>
          </label>
        </fieldset>
      ) : null}

      <Notice tone="info" title="How this link works">
        Buyers pay through a verified payment provider without a SHONAX account.
        A payment is only marked successful after server-side provider
        verification or a signed webhook.
      </Notice>

      <div className="border-t border-line pt-4">
        <button
          type="submit"
          disabled={pending}
          className={buttonClasses("primary", "md")}
        >
          {pending
            ? isEdit
              ? "Saving…"
              : "Creating link…"
            : isEdit
              ? "Save changes"
              : "Create payment link"}
        </button>
      </div>
    </form>
  );
}
