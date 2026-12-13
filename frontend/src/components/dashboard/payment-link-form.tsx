"use client";

import { useActionState, useState } from "react";
import type {
  CheckoutUploadMimeType,
  PaymentLink,
  PaymentLinkField,
  PaymentLinkFieldType,
} from "@shonax/backend/contracts";
import {
  createPaymentLinkAction,
  updatePaymentLinkAction,
} from "@/app/actions/payment-links";
import { initialPaymentLinkFormState } from "@/lib/dashboard/payment-link-form-state";
import { minorToMajorInput } from "@/lib/dashboard/format";
import { isoToDateTimeLocal } from "@/lib/payments/links";
import {
  FIELD_TYPE_OPTIONS,
  UPLOAD_MIME_OPTIONS,
  acceptForField,
  createFieldId,
  isFileField,
  isOptionField,
  isTextLikeField,
} from "@/lib/payments/field-types";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/form-field";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  EyeIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/ui/icons";

const MAX_FIELDS = 40;

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-xs text-accent-strong">
      {message}
    </p>
  );
}

const inputClass =
  "mt-1.5 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-60";
const textareaClass =
  "mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-60";

function emptyField(createId: () => string): PaymentLinkField {
  return {
    id: createId(),
    label: "",
    type: "text",
    required: false,
  };
}

export function PaymentLinkForm({
  defaultCurrency = "USD",
  currencyOptions = [],
  link,
}: {
  defaultCurrency?: string;
  /** Supported pricing currency codes from the public catalog, when available. */
  currencyOptions?: string[];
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
  const [neverExpires, setNeverExpires] = useState(!link?.expiresAt);
  const [showPreview, setShowPreview] = useState(false);

  function nextFieldId() {
    return createFieldId((candidate) =>
      customFields.some((field) => field.id === candidate),
    );
  }

  function addCustomField(type: PaymentLinkFieldType = "text") {
    if (customFields.length >= MAX_FIELDS) return;
    const field = emptyField(nextFieldId);
    field.type = type;
    if (isOptionField(type)) field.options = ["Option 1"];
    if (isFileField(type)) {
      field.allowedFileTypes = ["application/pdf"];
      field.maxFileSizeMb = 5;
    }
    setCustomFields((current) => [...current, field]);
  }

  function updateCustomField(index: number, patch: Partial<PaymentLinkField>) {
    setCustomFields((current) =>
      current.map((field, position) => {
        if (position !== index) return field;
        const next = { ...field, ...patch };
        if (patch.type) {
          if (!isOptionField(patch.type)) delete next.options;
          else if (!next.options?.length) next.options = ["Option 1"];
          if (!isFileField(patch.type)) {
            delete next.allowedFileTypes;
            delete next.maxFileSizeMb;
          } else if (!next.allowedFileTypes?.length) {
            next.allowedFileTypes = ["application/pdf"];
            next.maxFileSizeMb = 5;
          }
        }
        return next;
      }),
    );
  }

  function removeCustomField(index: number) {
    setCustomFields((current) =>
      current.filter((_field, position) => position !== index),
    );
  }

  function moveCustomField(index: number, direction: -1 | 1) {
    setCustomFields((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function toggleAllowedType(index: number, mime: CheckoutUploadMimeType, checked: boolean) {
    const field = customFields[index];
    if (!field) return;
    const current = field.allowedFileTypes ?? [];
    const next = checked
      ? [...new Set([...current, mime])]
      : current.filter((entry) => entry !== mime);
    updateCustomField(index, { allowedFileTypes: next });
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
          label="Payment Title *"
          placeholder="e.g. Online Course Access"
          maxLength={160}
          defaultValue={link?.title}
          required
          disabled={pending}
          aria-invalid={Boolean(state.fieldErrors.title)}
          aria-describedby={state.fieldErrors.title ? "link-title-error" : undefined}
        />
        <FieldError id="link-title-error" message={state.fieldErrors.title} />
      </div>

      <div className="grid grid-cols-[1fr_7.5rem] gap-3 sm:grid-cols-[1fr_10rem]">
        <div>
          <TextField
            id="link-amount"
            name="amount"
            label="Amount *"
            inputMode="decimal"
            placeholder="150.00"
            defaultValue={
              link ? minorToMajorInput(link.amountMinor, link.currency) : undefined
            }
            required
            disabled={pending}
            aria-invalid={Boolean(state.fieldErrors.amount)}
            aria-describedby={state.fieldErrors.amount ? "link-amount-error" : undefined}
          />
          <FieldError id="link-amount-error" message={state.fieldErrors.amount} />
        </div>

        <div>
          <label htmlFor="link-currency" className="text-sm font-medium text-ink/70">
            Currency
          </label>
          {currencyOptions.length > 0 ? (
            <select
              id="link-currency"
              name="currency"
              defaultValue={link?.currency ?? defaultCurrency}
              required
              disabled={pending}
              aria-invalid={Boolean(state.fieldErrors.currency)}
              aria-describedby={
                state.fieldErrors.currency ? "link-currency-error" : undefined
              }
              className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink shadow-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70"
            >
              {currencyOptions.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="link-currency"
              name="currency"
              defaultValue={link?.currency ?? defaultCurrency}
              maxLength={3}
              required
              disabled={pending}
              aria-invalid={Boolean(state.fieldErrors.currency)}
              aria-describedby={
                state.fieldErrors.currency ? "link-currency-error" : undefined
              }
              className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm uppercase text-ink shadow-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70"
            />
          )}
          <FieldError id="link-currency-error" message={state.fieldErrors.currency} />
        </div>
      </div>

      <div>
        <label htmlFor="link-description" className="text-sm font-medium text-ink">
          Description (Optional)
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
          id="link-expires"
          name="expiresAt"
          type="datetime-local"
          label="Expiry Date (Optional)"
          defaultValue={isoToDateTimeLocal(link?.expiresAt ?? null)}
          disabled={pending || neverExpires}
          aria-invalid={Boolean(state.fieldErrors.expiresAt)}
          aria-describedby={state.fieldErrors.expiresAt ? "link-expires-error" : undefined}
        />
        <FieldError id="link-expires-error" message={state.fieldErrors.expiresAt} />
        <label className="mt-2 flex items-center gap-2 text-sm text-ink/75">
          <input
            type="checkbox"
            name="neverExpires"
            value="true"
            checked={neverExpires}
            onChange={(event) => setNeverExpires(event.target.checked)}
            disabled={pending}
            className="h-4 w-4 rounded border-line text-brand-text focus:ring-brand"
          />
          Never expires
        </label>
        <p className="mt-1.5 text-xs leading-6 text-ink/55">
          Expired links cannot create quotes or start checkout. Leave “Never expires”
          on to keep the link open until you disable it.
        </p>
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
              className="mt-0.5 h-4 w-4 rounded border-line text-brand-text focus:ring-brand"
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
              className="mt-0.5 h-4 w-4 rounded border-line text-brand-text"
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
              className="mt-0.5 h-4 w-4 rounded border-line text-brand-text focus:ring-brand"
            />
            <span>
              Phone number
              <span className="block text-xs text-ink/55">
                Show a phone field at checkout.
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      <fieldset className="rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <legend className="text-sm font-semibold text-ink">
            Customer Information / Checkout Form
          </legend>
        </div>
        <p className="mt-2 text-xs leading-6 text-ink/55">
          Add any fields your customers must complete before paying — for example a
          registration number, school name, product choice, or a supporting
          document (PDF) upload. Fields appear on the public checkout exactly as configured here.
          You can use up to {MAX_FIELDS} fields.
        </p>
        <FieldError
          id="link-custom-fields-error"
          message={state.fieldErrors.customFields}
        />

        {customFields.length === 0 ? (
          <p className="mt-3 rounded-xl bg-ivory/70 px-3 py-2 text-xs text-ink/55">
            No custom fields yet. Add the details you need from customers.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {customFields.map((field, index) => (
              <li
                key={field.id}
                className="rounded-xl border border-line bg-ivory/40 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-ink/70">
                    Field {index + 1}
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveCustomField(index, -1)}
                      disabled={pending || index === 0}
                      aria-label={`Move ${field.label || "field"} up`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink/60 disabled:opacity-40"
                    >
                      <ChevronUpIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveCustomField(index, 1)}
                      disabled={pending || index === customFields.length - 1}
                      aria-label={`Move ${field.label || "field"} down`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink/60 disabled:opacity-40"
                    >
                      <ChevronDownIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCustomField(index)}
                      disabled={pending}
                      aria-label={`Remove ${field.label || "custom field"}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white px-2 text-ink/60 hover:text-accent-strong"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-2 grid gap-3">
                  <div>
                    <label htmlFor={`custom-field-${index}`} className="text-xs font-medium text-ink/70">
                      Field label
                    </label>
                    <input
                      id={`custom-field-${index}`}
                      value={field.label}
                      onChange={(event) => updateCustomField(index, { label: event.target.value })}
                      maxLength={120}
                      disabled={pending}
                      placeholder="e.g. Registration number"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor={`custom-field-desc-${index}`} className="text-xs font-medium text-ink/70">
                      Instructions (optional)
                    </label>
                    <input
                      id={`custom-field-desc-${index}`}
                      value={field.description ?? ""}
                      onChange={(event) =>
                        updateCustomField(index, { description: event.target.value || undefined })
                      }
                      maxLength={400}
                      disabled={pending}
                      placeholder="Help text shown under the field"
                      className={inputClass}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <div>
                      <label htmlFor={`custom-field-type-${index}`} className="text-xs font-medium text-ink/70">
                        Field type
                      </label>
                      <select
                        id={`custom-field-type-${index}`}
                        value={field.type}
                        onChange={(event) =>
                          updateCustomField(index, {
                            type: event.target.value as PaymentLinkFieldType,
                          })
                        }
                        disabled={pending}
                        className={inputClass}
                      >
                        {FIELD_TYPE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="flex items-center gap-2 pb-2 text-xs text-ink/70">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(event) =>
                          updateCustomField(index, { required: event.target.checked })
                        }
                        disabled={pending}
                        className="h-4 w-4 rounded border-line text-brand-text"
                      />
                      Required
                    </label>
                  </div>

                  {isTextLikeField(field.type) ? (
                    <div>
                      <label htmlFor={`custom-field-ph-${index}`} className="text-xs font-medium text-ink/70">
                        Placeholder (optional)
                      </label>
                      <input
                        id={`custom-field-ph-${index}`}
                        value={field.placeholder ?? ""}
                        onChange={(event) =>
                          updateCustomField(index, { placeholder: event.target.value || undefined })
                        }
                        maxLength={120}
                        disabled={pending}
                        placeholder="Shown in the empty field"
                        className={inputClass}
                      />
                    </div>
                  ) : null}

                  {(field.type === "text" || field.type === "textarea" || field.type === "email" || field.type === "tel") ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor={`custom-field-minlen-${index}`} className="text-xs font-medium text-ink/70">
                          Min characters
                        </label>
                        <input
                          id={`custom-field-minlen-${index}`}
                          type="number"
                          min={0}
                          value={field.minLength ?? ""}
                          onChange={(event) =>
                            updateCustomField(index, {
                              minLength: event.target.value ? Number(event.target.value) : undefined,
                            })
                          }
                          disabled={pending}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`custom-field-maxlen-${index}`} className="text-xs font-medium text-ink/70">
                          Max characters
                        </label>
                        <input
                          id={`custom-field-maxlen-${index}`}
                          type="number"
                          min={1}
                          value={field.maxLength ?? ""}
                          onChange={(event) =>
                            updateCustomField(index, {
                              maxLength: event.target.value ? Number(event.target.value) : undefined,
                            })
                          }
                          disabled={pending}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  ) : null}

                  {field.type === "number" ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor={`custom-field-min-${index}`} className="text-xs font-medium text-ink/70">
                          Minimum value
                        </label>
                        <input
                          id={`custom-field-min-${index}`}
                          type="number"
                          value={field.min ?? ""}
                          onChange={(event) =>
                            updateCustomField(index, {
                              min: event.target.value ? Number(event.target.value) : undefined,
                            })
                          }
                          disabled={pending}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`custom-field-max-${index}`} className="text-xs font-medium text-ink/70">
                          Maximum value
                        </label>
                        <input
                          id={`custom-field-max-${index}`}
                          type="number"
                          value={field.max ?? ""}
                          onChange={(event) =>
                            updateCustomField(index, {
                              max: event.target.value ? Number(event.target.value) : undefined,
                            })
                          }
                          disabled={pending}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  ) : null}

                  {isOptionField(field.type) ? (
                    <div>
                      <label htmlFor={`custom-field-options-${index}`} className="text-xs font-medium text-ink/70">
                        Options — one per line
                      </label>
                      <textarea
                        id={`custom-field-options-${index}`}
                        rows={3}
                        value={(field.options ?? []).join("\n")}
                        onChange={(event) =>
                          updateCustomField(index, {
                            options: event.target.value.split("\n").map((line) => line.trim()).filter(Boolean),
                          })
                        }
                        disabled={pending}
                        placeholder={"Option 1\nOption 2"}
                        className={textareaClass}
                      />
                    </div>
                  ) : null}

                  {isFileField(field.type) ? (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-ink/70">Allowed file types</p>
                      <div className="grid grid-cols-2 gap-2">
                        {UPLOAD_MIME_OPTIONS.map((option) => (
                          <label key={option.value} className="flex items-center gap-2 text-xs text-ink/75">
                            <input
                              type="checkbox"
                              checked={(field.allowedFileTypes ?? []).includes(option.value)}
                              onChange={(event) => toggleAllowedType(index, option.value, event.target.checked)}
                              disabled={pending}
                              className="h-4 w-4 rounded border-line text-brand-text"
                            />
                            {option.label}
                          </label>
                        ))}
                      </div>
                      <div>
                        <label htmlFor={`custom-field-maxmb-${index}`} className="text-xs font-medium text-ink/70">
                          Maximum file size (MB, 1–10)
                        </label>
                        <input
                          id={`custom-field-maxmb-${index}`}
                          type="number"
                          min={1}
                          max={10}
                          value={field.maxFileSizeMb ?? 5}
                          onChange={(event) =>
                            updateCustomField(index, {
                              maxFileSizeMb: event.target.value ? Number(event.target.value) : undefined,
                            })
                          }
                          disabled={pending}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => addCustomField("text")}
            disabled={pending || customFields.length >= MAX_FIELDS}
            className={buttonClasses("secondary", "sm")}
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Add Field
          </button>
          <button
            type="button"
            onClick={() => setShowPreview((value) => !value)}
            disabled={pending || customFields.length === 0}
            className={buttonClasses("ghost", "sm")}
            aria-expanded={showPreview}
          >
            <EyeIcon className="h-4 w-4" />
            {showPreview ? "Hide preview" : "Preview form"}
          </button>
        </div>

        {showPreview && customFields.length > 0 ? (
          <div className="mt-4 rounded-xl border border-line bg-ivory/60 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/55">
              Customer preview
            </p>
            <div className="mt-3 space-y-4">
              {customFields.map((field) => (
                <div key={`preview-${field.id}`}>
                  <p className="text-sm font-medium text-ink">
                    {field.label || "Untitled field"}
                    {!field.required ? " (optional)" : ""}
                  </p>
                  {field.description ? (
                    <p className="mt-0.5 text-xs text-ink/55">{field.description}</p>
                  ) : null}
                  <PreviewField field={field} />
                </div>
              ))}
            </div>
          </div>
        ) : null}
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
              className="mt-0.5 h-4 w-4 rounded border-line text-brand-text"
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
              className="mt-0.5 h-4 w-4 rounded border-line text-brand-text"
            />
            <span>
              Apply amount or currency changes only to future payments
              <span className="block text-xs text-ink/55">
                Required if this link already has verified payments. Past payment
                rows and submitted customer information are never rewritten.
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
          className={buttonClasses("primary", "md", "h-12 w-full text-base sm:w-auto sm:min-w-56")}
        >
          {pending
            ? isEdit
              ? "Saving…"
              : "Creating link…"
            : isEdit
              ? "Save changes"
              : "Create Link"}
        </button>
      </div>
    </form>
  );
}

function PreviewField({ field }: { field: PaymentLinkField }) {
  const className =
    "mt-1.5 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink/60 disabled:opacity-70";
  if (field.type === "textarea") {
    return <textarea rows={3} disabled placeholder={field.placeholder} className={className} />;
  }
  if (field.type === "select") {
    return (
      <select disabled className={className}>
        <option>{field.placeholder ?? "Choose an option"}</option>
        {(field.options ?? []).map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    );
  }
  if (field.type === "radio" || field.type === "checkbox") {
    return (
      <div className="mt-1.5 space-y-1.5">
        {(field.options ?? []).map((option) => (
          <label key={option} className="flex items-center gap-2 text-sm text-ink/70">
            <input
              type={field.type === "radio" ? "radio" : "checkbox"}
              disabled
              className="h-4 w-4 rounded border-line"
            />
            {option}
          </label>
        ))}
      </div>
    );
  }
  if (isFileField(field.type)) {
    return (
      <input
        type="file"
        disabled
        accept={acceptForField(field)}
        className="mt-1.5 w-full text-sm text-ink/60"
      />
    );
  }
  const inputType =
    field.type === "email"
      ? "email"
      : field.type === "tel"
        ? "tel"
        : field.type === "number"
          ? "number"
          : field.type === "date"
            ? "date"
            : "text";
  return (
    <input
      type={inputType}
      disabled
      placeholder={field.placeholder}
      className={className}
    />
  );
}
