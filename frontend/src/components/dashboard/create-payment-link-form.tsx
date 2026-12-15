"use client";

import { useActionState, useRef, useState } from "react";
import type {
  PaymentLinkField,
  PaymentLinkFieldType,
  SupportedCurrency,
} from "@shonax/backend/contracts";
import { createPaymentLinkAction } from "@/app/actions/payment-links";
import { initialPaymentLinkFormState } from "@/lib/dashboard/payment-link-form-state";
import { formatMinorCurrency, majorToMinor } from "@/lib/dashboard/format";
import {
  CUSTOM_FIELD_TYPE_OPTIONS,
  FIELD_TYPE_LABELS,
  acceptForField,
  createFieldId,
  isFileField,
} from "@/lib/payments/field-types";
import { ShonaxLogo } from "@/components/brand/logo";
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  MailIcon,
  PhoneIcon,
  PlusIcon,
  TrashIcon,
  UserRoundIcon,
} from "@/components/ui/icons";

const MAX_FIELDS = 40;

const inputClass =
  "h-10 w-full rounded-lg border border-[#dfe4f2] bg-white px-3 text-sm text-[#0f172a] outline-none transition placeholder:text-[#9aa3b5] focus:border-[#0b6b2c] focus:ring-2 focus:ring-[#0b6b2c]/15 disabled:cursor-not-allowed disabled:bg-[#f7f8fc] disabled:opacity-70";
const textareaClass =
  "w-full rounded-lg border border-[#dfe4f2] bg-white px-3 py-2.5 text-sm text-[#0f172a] outline-none transition placeholder:text-[#9aa3b5] focus:border-[#0b6b2c] focus:ring-2 focus:ring-[#0b6b2c]/15 disabled:cursor-not-allowed disabled:bg-[#f7f8fc] disabled:opacity-70";

function GripIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <circle cx="9" cy="6" r="1.4" />
      <circle cx="15" cy="6" r="1.4" />
      <circle cx="9" cy="12" r="1.4" />
      <circle cx="15" cy="12" r="1.4" />
      <circle cx="9" cy="18" r="1.4" />
      <circle cx="15" cy="18" r="1.4" />
    </svg>
  );
}

function Label({
  htmlFor,
  children,
  required = false,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-[13px] font-semibold text-[#111827]"
    >
      {children}
      {required ? <span className="ml-0.5 text-[#fc4f5b]">*</span> : null}
    </label>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-xs font-medium text-[#d64545]">
      {message}
    </p>
  );
}

function SectionHeading({
  index,
  title,
}: {
  index: number;
  title: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0b6b2c] text-[11px] font-bold text-white">
        {index}
      </span>
      <h2 className="text-lg font-bold tracking-[-0.01em] text-[#0f172a]">
        {title}
      </h2>
    </div>
  );
}

function emptyField(createId: () => string): PaymentLinkField {
  // Text and Number fields are mandatory by design: there is no
  // Optional/Required selector in the builder.
  return { id: createId(), label: "", type: "text", required: true };
}

export function CreatePaymentLinkForm({
  defaultCurrency = "USD",
  currencies = [],
}: {
  defaultCurrency?: string;
  currencies?: SupportedCurrency[];
}) {
  const [state, formAction, pending] = useActionState(
    createPaymentLinkAction,
    initialPaymentLinkFormState,
  );
  const [title, setTitle] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [collectName, setCollectName] = useState(true);
  const [collectPhone, setCollectPhone] = useState(false);
  const [customFields, setCustomFields] = useState<PaymentLinkField[]>([]);
  const [expiresAt, setExpiresAt] = useState("");
  const [neverExpires, setNeverExpires] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  const symbol =
    currencies.find((item) => item.code === currency)?.symbol ?? currency;

  function nextFieldId() {
    return createFieldId((candidate) =>
      customFields.some((field) => field.id === candidate),
    );
  }

  function addCustomField() {
    if (customFields.length >= MAX_FIELDS) return;
    setCustomFields((current) => [...current, emptyField(nextFieldId)]);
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

  const amountMinor =
    majorToMinor(amount, /^[A-Z]{3}$/.test(currency) ? currency : "USD") ?? 0;
  const previewAmount = formatMinorCurrency(amountMinor, currency);

  return (
    <form
      id="create-payment-link"
      action={formAction}
      noValidate
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]"
    >
      <input type="hidden" name="customFields" value={JSON.stringify(customFields)} />
      <input type="hidden" name="collectEmail" value="true" />

      {/* ---------- Main form card ---------- */}
      <section className="min-w-0 rounded-2xl border border-[#e9ecf7] bg-white p-5 shadow-[0_24px_60px_-50px_rgba(15,23,42,0.35)] sm:p-7">
        {state.status === "error" ? (
          <div
            aria-live="polite"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#f5c2c0] bg-[#fdf2f2] px-4 py-3 text-sm text-[#9f2d2d]"
          >
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{state.message}</span>
          </div>
        ) : null}

        <SectionHeading index={1} title="Payment Information" />

        <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <div>
            <Label htmlFor="link-title" required>
              Payment Link Title
            </Label>
            <input
              ref={titleRef}
              id="link-title"
              name="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={160}
              required
              disabled={pending}
              placeholder="e.g. Premium Design Service"
              aria-invalid={Boolean(state.fieldErrors.title)}
              aria-describedby={state.fieldErrors.title ? "link-title-error" : undefined}
              className={`mt-1.5 ${inputClass}`}
            />
            <FieldError id="link-title-error" message={state.fieldErrors.title} />
          </div>

          <div>
            <Label htmlFor="link-currency" required>
              Currency
            </Label>
            <select
              id="link-currency"
              name="currency"
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              required
              disabled={pending}
              aria-invalid={Boolean(state.fieldErrors.currency)}
              aria-describedby={state.fieldErrors.currency ? "link-currency-error" : undefined}
              className={`mt-1.5 ${inputClass}`}
            >
              {currencies.length > 0 ? (
                currencies.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code} ({item.symbol})
                  </option>
                ))
              ) : (
                <option value={defaultCurrency}>{defaultCurrency}</option>
              )}
            </select>
            <FieldError id="link-currency-error" message={state.fieldErrors.currency} />
          </div>
        </div>

        <div className="mt-4 sm:max-w-[280px]">
          <Label htmlFor="link-amount" required>
            Amount
          </Label>
          <div className="relative mt-1.5">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-[#5b6478]">
              {symbol}
            </span>
            <input
              id="link-amount"
              name="amount"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              inputMode="decimal"
              required
              disabled={pending}
              placeholder="0.00"
              aria-invalid={Boolean(state.fieldErrors.amount)}
              aria-describedby={state.fieldErrors.amount ? "link-amount-error" : undefined}
              className={`${inputClass} pl-10`}
            />
          </div>
          <FieldError id="link-amount-error" message={state.fieldErrors.amount} />
        </div>

        <div className="mt-4">
          <Label htmlFor="link-description">Description (Optional)</Label>
          <textarea
            id="link-description"
            name="description"
            rows={3}
            maxLength={500}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            disabled={pending}
            placeholder="What is this collection for?"
            className={`mt-1.5 ${textareaClass}`}
            aria-describedby={state.fieldErrors.description ? "link-description-error" : undefined}
          />
          <div className="mt-1 flex items-center justify-between gap-3">
            <FieldError id="link-description-error" message={state.fieldErrors.description} />
            <span className="ml-auto text-[11px] tabular-nums text-[#5b6478]">
              {description.length}/500
            </span>
          </div>
        </div>

        {/* ---------- Customer information ---------- */}
        <div className="mt-7 border-t border-[#eef0f8] pt-6">
          <SectionHeading index={2} title="Customer Information" />
          <p className="mt-1.5 text-sm text-[#5b6478]">
            Choose the customer details you want to collect.
          </p>
          <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
            <label className="flex items-center gap-2 text-sm text-[#0f172a]">
              <input
                type="checkbox"
                name="collectName"
                checked={collectName}
                onChange={(event) => setCollectName(event.target.checked)}
                disabled={pending}
                className="h-4 w-4 rounded accent-[#0b6b2c]"
              />
              Full Name
            </label>
            <label className="flex items-center gap-2 text-sm text-[#0f172a]">
              <input
                type="checkbox"
                checked
                disabled
                className="h-4 w-4 rounded accent-[#0b6b2c]"
              />
              Email Address
            </label>
            <label className="flex items-center gap-2 text-sm text-[#0f172a]">
              <input
                type="checkbox"
                name="collectPhone"
                checked={collectPhone}
                onChange={(event) => setCollectPhone(event.target.checked)}
                disabled={pending}
                className="h-4 w-4 rounded accent-[#0b6b2c]"
              />
              Phone Number
            </label>
          </div>
        </div>

        {/* ---------- Additional information / custom fields ---------- */}
        <div className="mt-7 border-t border-[#eef0f8] pt-6">
          <SectionHeading index={3} title="Additional Information" />
          <p className="mt-1.5 text-sm text-[#5b6478]">
            Add the details you need from customers before they pay. Fields
            appear at checkout in this order and every one is required.
          </p>
          <FieldError id="link-custom-fields-error" message={state.fieldErrors.customFields} />

          {customFields.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-[#e2e6f2] bg-[#fafbfe] px-4 py-3 text-xs text-[#5b6478]">
              No custom fields yet. Add a Text or Number field if you need more
              than the customer details above.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {customFields.map((field, index) => (
                <li
                  key={field.id}
                  className="rounded-xl border border-[#e9ecf7] bg-white"
                >
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <GripIcon className="h-4 w-4 shrink-0 text-[#b6bccb]" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#0f172a]">
                      {field.label || "Untitled field"}
                    </span>
                    <span className="hidden shrink-0 rounded-full bg-[#f2f4fa] px-2 py-0.5 text-[11px] font-medium text-[#5b6478] sm:block">
                      {FIELD_TYPE_LABELS[field.type]}
                    </span>
                    <div className="ml-1 flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveCustomField(index, -1)}
                        disabled={pending || index === 0}
                        aria-label={`Move ${field.label || "field"} up`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#7b8499] transition-colors hover:bg-[#f2f4fa] hover:text-[#0f172a] disabled:opacity-35"
                      >
                        <ChevronUpIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveCustomField(index, 1)}
                        disabled={pending || index === customFields.length - 1}
                        aria-label={`Move ${field.label || "field"} down`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#7b8499] transition-colors hover:bg-[#f2f4fa] hover:text-[#0f172a] disabled:opacity-35"
                      >
                        <ChevronDownIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCustomField(index)}
                        disabled={pending}
                        aria-label={`Remove ${field.label || "custom field"}`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#7b8499] transition-colors hover:bg-[#fdf2f2] hover:text-[#d64545]"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 border-t border-[#eef0f8] px-3 py-3 sm:grid-cols-2">
                    <div>
                      <Label htmlFor={`custom-field-${index}`}>Field label</Label>
                      <input
                        id={`custom-field-${index}`}
                        value={field.label}
                        onChange={(event) =>
                          updateCustomField(index, { label: event.target.value })
                        }
                        maxLength={120}
                        disabled={pending}
                        placeholder="e.g. Phone number"
                        className={`mt-1.5 ${inputClass}`}
                      />
                    </div>
                    <div>
                      <Label htmlFor={`custom-field-type-${index}`}>Field type</Label>
                      <select
                        id={`custom-field-type-${index}`}
                        value={field.type}
                        onChange={(event) =>
                          updateCustomField(index, {
                            type: event.target.value as PaymentLinkFieldType,
                          })
                        }
                        disabled={pending}
                        className={`mt-1.5 ${inputClass}`}
                      >
                        {CUSTOM_FIELD_TYPE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                        {field.type !== "text" && field.type !== "number" ? (
                          <option value={field.type} disabled>
                            {FIELD_TYPE_LABELS[field.type]} (legacy)
                          </option>
                        ) : null}
                      </select>
                      <p className="mt-1 text-xs text-[#5b6478]">
                        Text or Number. Every field is required.
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={addCustomField}
            disabled={pending || customFields.length >= MAX_FIELDS}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0b6b2c] transition-colors hover:text-[#085422] disabled:opacity-50"
          >
            <PlusIcon className="h-4 w-4" />
            Add Custom Field
          </button>
        </div>

        {/* ---------- Payment link settings ---------- */}
        <div className="mt-7 border-t border-[#eef0f8] pt-6">
          <button
            type="button"
            onClick={() => setSettingsOpen((open) => !open)}
            aria-expanded={settingsOpen}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0b6b2c] text-[11px] font-bold text-white">
                4
              </span>
              <span className="text-lg font-bold tracking-[-0.01em] text-[#0f172a]">
                Payment Link Settings
              </span>
            </span>
            <ChevronDownIcon
              className={`h-5 w-5 shrink-0 text-[#5b6478] transition-transform ${settingsOpen ? "rotate-180" : ""}`}
            />
          </button>
          <p className="mt-1.5 pl-10 text-sm text-[#5b6478]">
            Configure additional settings for your payment link.
          </p>

          <div className={`mt-4 space-y-4 pl-0 sm:pl-10 ${settingsOpen ? "" : "hidden"}`}>
              <div>
                <Label htmlFor="link-expires">Expiry date (optional)</Label>
                <input
                  id="link-expires"
                  name="expiresAt"
                  type="date"
                  value={expiresAt}
                  onChange={(event) => setExpiresAt(event.target.value)}
                  disabled={pending || neverExpires}
                  className={`mt-1.5 ${inputClass}`}
                  aria-invalid={Boolean(state.fieldErrors.expiresAt)}
                  aria-describedby={
                    state.fieldErrors.expiresAt
                      ? "link-expires-error"
                      : "link-expires-hint"
                  }
                />
                <p id="link-expires-hint" className="mt-1 text-xs text-[#5b6478]">
                  The link expires at the end of the selected day in your
                  account time zone. The time is set automatically.
                </p>
                <FieldError id="link-expires-error" message={state.fieldErrors.expiresAt} />
                <label className="mt-2 flex items-center gap-2 text-sm text-[#0f172a]">
                  <input
                    type="checkbox"
                    name="neverExpires"
                    value="true"
                    checked={neverExpires}
                    onChange={(event) => setNeverExpires(event.target.checked)}
                    disabled={pending}
                    className="h-4 w-4 rounded accent-[#0b6b2c]"
                  />
                  Never expires
                </label>
              </div>
          </div>
        </div>
      </section>

      {/* ---------- Preview column ---------- */}
      <aside className="hidden min-w-0 lg:block">
        <div className="rounded-2xl border border-[#e9ecf7] bg-white p-6 shadow-[0_24px_60px_-50px_rgba(15,23,42,0.35)]">
          <h2 className="text-base font-bold text-[#0f172a]">Preview</h2>

          <div className="mt-4 rounded-xl border border-[#eef0f8] bg-[#fafbfe] px-5 py-6">
            <ShonaxLogo size="sm" />

            <p className="mt-4 break-words text-lg font-bold tracking-tight text-[#0f172a]">
              {title || "Payment link title"}
            </p>
            {description ? (
              <p className="mt-1 break-words text-xs leading-5 text-[#5b6478]">
                {description}
              </p>
            ) : null}
            <p className="mt-3 text-xl font-extrabold tracking-tight text-[#0a4a2d]">
              {previewAmount}
            </p>

            <div className="mt-5 space-y-4">
              {collectName ? (
                <PreviewField label="Full Name" required icon="user" placeholder="Enter your full name" />
              ) : null}
              <PreviewField label="Email Address" required icon="mail" placeholder="Enter your email address" />
              {collectPhone ? (
                <PreviewField label="Phone Number" required icon="phone" placeholder="Enter your phone number" />
              ) : null}
              {customFields.map((field) => (
                <PreviewCustomField key={`preview-${field.id}`} field={field} />
              ))}
            </div>

            <div className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0b6b2c] text-sm font-semibold text-white">
              Pay {previewAmount}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-end gap-5">
          <button
            type="button"
            onClick={() => {
              titleRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
              titleRef.current?.focus({ preventScroll: true });
            }}
            className="text-sm font-semibold text-[#0f172a] transition-colors hover:text-[#0b6b2c]"
          >
            Back to Edit
          </button>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-11 items-center justify-center rounded-full bg-[#0b6b2c] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#085422] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b6b2c] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? "Creating link…" : "Create Payment Link"}
          </button>
        </div>
      </aside>

      {/* Mobile actions stay with the form, matching the mobile reference. */}
      <div className="flex items-center gap-3 lg:hidden">
        <button
          type="button"
          onClick={() => {
            titleRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
            titleRef.current?.focus({ preventScroll: true });
          }}
          className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-[#dfe4f2] bg-white text-sm font-semibold text-[#0f172a]"
        >
          Back to Edit
        </button>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-[#0b6b2c] text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? "Creating link…" : "Create Payment Link"}
        </button>
      </div>
    </form>
  );
}

function PreviewField({
  label,
  required = false,
  placeholder,
  icon,
}: {
  label: string;
  required?: boolean;
  placeholder: string;
  icon?: "user" | "mail" | "phone";
}) {
  const Icon = icon === "user" ? UserRoundIcon : icon === "mail" ? MailIcon : icon === "phone" ? PhoneIcon : null;
  return (
    <div>
      <p className="text-[11px] font-semibold text-[#0f172a]">
        {label}
        {required ? <span className="ml-0.5 text-[#fc4f5b]">*</span> : null}
      </p>
      <div className="relative mt-1">
        {Icon ? (
          <Icon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9aa3b5]" />
        ) : null}
        <input
          disabled
          placeholder={placeholder}
          className={`h-9 w-full rounded-lg border border-[#dfe4f2] bg-white pr-3 text-xs text-[#0f172a] placeholder:text-[#9aa3b5] ${Icon ? "pl-9" : "pl-3"}`}
        />
      </div>
    </div>
  );
}

function PreviewCustomField({ field }: { field: PaymentLinkField }) {
  const mandatory =
    field.required || field.type === "text" || field.type === "number";
  const label = (
    <p className="text-[11px] font-semibold text-[#0f172a]">
      {field.label || "Untitled field"}
      {mandatory ? <span className="ml-0.5 text-[#fc4f5b]">*</span> : null}
    </p>
  );
  const control = "mt-1 h-9 w-full rounded-lg border border-[#dfe4f2] bg-white px-3 text-xs text-[#0f172a] placeholder:text-[#9aa3b5]";

  if (field.type === "textarea") {
    return (
      <div>
        {label}
        <textarea disabled rows={2} placeholder={field.placeholder} className={control} />
      </div>
    );
  }
  if (field.type === "select") {
    return (
      <div>
        {label}
        <select disabled className={control}>
          <option>{field.placeholder ?? "Choose an option"}</option>
          {(field.options ?? []).map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </div>
    );
  }
  if (field.type === "radio" || field.type === "checkbox") {
    return (
      <div>
        {label}
        <div className="mt-1 space-y-1">
          {(field.options ?? []).map((option) => (
            <label key={option} className="flex items-center gap-2 text-xs text-[#5b6478]">
              <input type={field.type === "radio" ? "radio" : "checkbox"} disabled className="h-3.5 w-3.5" />
              {option}
            </label>
          ))}
        </div>
      </div>
    );
  }
  if (isFileField(field.type)) {
    return (
      <div>
        {label}
        <input type="file" disabled accept={acceptForField(field)} className="mt-1 w-full text-xs text-[#5b6478]" />
      </div>
    );
  }
  const inputType =
    field.type === "email" ? "email" : field.type === "tel" ? "tel" : field.type === "number" ? "text" : field.type === "date" ? "date" : "text";
  return (
    <div>
      {label}
      <input
        disabled
        type={inputType}
        inputMode={field.type === "number" ? "text" : undefined}
        placeholder={
          field.placeholder ??
          (field.type === "number" ? "e.g. 08012345678 or 12/04/2026" : undefined)
        }
        className={control}
      />
    </div>
  );
}
