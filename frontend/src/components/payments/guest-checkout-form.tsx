"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CheckoutInitialization,
  CheckoutUploadAuthorization,
  CurrencyCatalog,
  FxQuote,
  PaymentLinkField,
} from "@shonax/backend/contracts";
import { publicApiFetch } from "@/lib/api/public-client";
import {
  defaultChargeCurrency,
  isQuoteExpired,
  secondsUntil,
} from "@/lib/payments/checkout";
import { validateCheckoutFields, createSubmissionGate } from "@/lib/payments/checkout-form";
import { formatMinorCurrency } from "@/lib/dashboard/format";
import {
  acceptForField,
  guessMimeTypeFromName,
  isFileField,
} from "@/lib/payments/field-types";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  MailIcon,
  PhoneIcon,
  RefreshIcon,
  UploadIcon,
  UserRoundIcon,
} from "@/components/ui/icons";

type CheckoutState =
  | { status: "idle" }
  | { status: "submitting" }
  | { status: "error"; message: string }
  | { status: "started"; reference: string; checkoutUrl: string | null };

type FileFieldState = {
  file?: File;
  uploadId?: string;
  status: "idle" | "uploading" | "verified" | "error";
  message?: string;
};

type QuoteState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; quote: FxQuote }
  | { status: "error"; message: string };

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Merchant mark used in the checkout header. */
function MerchantIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M5.4 9h13.2l-1.1 9.2a2 2 0 0 1-2 1.8H8.5a2 2 0 0 1-2-1.8L5.4 9Z" />
      <path d="M9 9 11 4.5M15 9l-2-4.5" />
      <path d="M9.5 13v3M12 13v3M14.5 13v3" />
    </svg>
  );
}

/**
 * Guest checkout form.
 *
 * It only starts a checkout with the shared backend. The backend issues and
 * locks the FX quote; the browser cannot change the final charge amount. A
 * payment is successful only after provider verification.
 */
export function GuestCheckoutForm({
  linkCode,
  businessName,
  catalog,
  baseAmountMinor,
  baseCurrency,
  collectName,
  collectPhone,
  customFields = [],
  checkoutAvailable = true,
  providerMessage,
}: {
  linkCode: string;
  businessName?: string;
  catalog: CurrencyCatalog | null;
  baseAmountMinor: number;
  baseCurrency: string;
  collectName: boolean;
  collectPhone: boolean;
  customFields?: PaymentLinkField[];
  checkoutAvailable?: boolean;
  providerMessage?: string;
}) {
  const idempotencyKey = useRef<string | null>(null);
  const requestRef = useRef(0);
  const initialized = useRef(false);
  /**
   * Set synchronously before the first await so a double click (or an
   * Enter keypress while the request is in flight) can never create two
   * payments, even before React re-renders the disabled button.
   */
  const submissionGate = useRef(createSubmissionGate());
  const [state, setState] = useState<CheckoutState>({ status: "idle" });
  const [currency, setCurrency] = useState<string>(() =>
    catalog ? (defaultChargeCurrency(catalog, baseCurrency) ?? "") : "",
  );
  const [quoteState, setQuoteState] = useState<QuoteState>({ status: "idle" });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [fileStates, setFileStates] = useState<Record<string, FileFieldState>>({});

  const loadQuote = useCallback(
    async (targetCurrency: string) => {
      if (!checkoutAvailable || !targetCurrency) return;
      const requestId = ++requestRef.current;
      setQuoteState({ status: "loading" });

      const result = await publicApiFetch<FxQuote>("/api/v1/public/fx/quotes", {
        body: { linkCode, targetCurrency },
      });

      if (requestId !== requestRef.current) return;

      if (!result.ok) {
        setQuoteState({ status: "error", message: result.message });
        return;
      }

      setQuoteState({ status: "ready", quote: result.data });
      setRemainingSeconds(secondsUntil(result.data.expiresAt));
    },
    [checkoutAvailable, linkCode],
  );

  useEffect(() => {
    if (!catalog || initialized.current) return;
    initialized.current = true;
    if (!currency) return;
    const timer = window.setTimeout(() => {
      void loadQuote(currency);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [catalog, currency, loadQuote]);

  useEffect(() => {
    if (!quoteState || quoteState.status !== "ready") return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return current - 1;
      });
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [quoteState]);

  async function uploadFileForField(field: PaymentLinkField, file: File): Promise<string> {
    const mime = file.type || guessMimeTypeFromName(file.name);
    const allowed = field.allowedFileTypes ?? [];
    if (allowed.length > 0 && !allowed.includes(mime as never)) {
      throw new Error(`"${field.label}" does not accept ${file.type || "this file"} files.`);
    }
    const maxMb = Math.min(field.maxFileSizeMb ?? 10, 10);
    if (file.size > maxMb * 1024 * 1024) {
      throw new Error(`"${field.label}" must be ${maxMb} MB or smaller.`);
    }

    setFileStates((current) => ({
      ...current,
      [field.id]: { file, status: "uploading", message: "Uploading securely…" },
    }));

    try {
      const authorization = await publicApiFetch<CheckoutUploadAuthorization>(
        `/api/v1/public/payment-links/${encodeURIComponent(linkCode)}/uploads`,
        {
          body: {
            fieldId: field.id,
            fileName: file.name,
            contentType: mime,
            sizeBytes: file.size,
          },
        },
      );
      if (!authorization.ok) throw new Error(authorization.message);

      const uploadResponse = await fetch(authorization.data.uploadUrl, {
        method: "PUT",
        body: file,
        headers: mime ? { "content-type": mime } : undefined,
      });
      if (!uploadResponse.ok) {
        throw new Error("The file could not be uploaded. Please try again.");
      }

      const completion = await publicApiFetch<{ uploadId: string; status: string }>(
        `/api/v1/public/payment-links/${encodeURIComponent(linkCode)}/uploads/${authorization.data.uploadId}/complete`,
        { body: {} },
      );
      if (!completion.ok) throw new Error(completion.message);

      setFileStates((current) => ({
        ...current,
        [field.id]: { file, uploadId: authorization.data.uploadId, status: "verified", message: "File uploaded securely." },
      }));
      return authorization.data.uploadId;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The file could not be uploaded.";
      setFileStates((current) => ({
        ...current,
        [field.id]: { file, status: "error", message },
      }));
      throw error;
    }
  }

  function handleFileChange(field: PaymentLinkField, file: File | null) {
    if (!file) {
      setFileStates((current) => ({ ...current, [field.id]: { status: "idle" } }));
      return;
    }
    void uploadFileForField(field, file).catch(() => undefined);
  }

  function handleCurrencyChange(next: string) {
    idempotencyKey.current = null;
    setCurrency(next);
    void loadQuote(next);
  }

  function refreshQuote() {
    idempotencyKey.current = null;
    void loadQuote(currency);
  }

  function clearFieldError(key: string) {
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  /**
   * Client-side validation mirrors the backend checkout contract (the
   * backend remains authoritative and re-validates every answer).
   * Returns errors keyed by field name/id, in display order.
   */
  function validateFields(form: FormData): Record<string, string> {
    const customValues: Record<string, string | string[]> = {};
    for (const field of customFields) {
      if (isFileField(field.type)) continue;
      if (field.type === "checkbox") {
        const values = form
          .getAll(`customField:${field.id}`)
          .map((entry) => String(entry));
        if (values.length > 0) customValues[field.id] = values;
        continue;
      }
      const value = String(form.get(`customField:${field.id}`) ?? "");
      if (value.trim()) customValues[field.id] = value;
    }

    return validateCheckoutFields({
      collectName,
      collectPhone,
      values: {
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        phone: String(form.get("phone") ?? ""),
      },
      customFields,
      customValues,
      fileSelections: Object.fromEntries(
        Object.entries(fileStates).map(([id, state]) => [
          id,
          { hasFile: Boolean(state.file || state.uploadId), uploadId: state.uploadId },
        ]),
      ),
    });
  }

  function focusFirstError(errors: Record<string, string>) {
    const order = [
      "email",
      "phone",
      "name",
      ...customFields.map((field) => field.id),
    ];
    for (const key of order) {
      if (!errors[key]) continue;
      const elementId =
        key === "name"
          ? "pay-name"
          : key === "email"
            ? "pay-email"
            : key === "phone"
              ? "pay-phone"
              : `pay-custom-${key}`;
      document.getElementById(elementId)?.focus();
      return;
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checkoutAvailable || !submissionGate.current.tryEnter()) return;

    const form = new FormData(event.currentTarget);
    const errors = validateFields(form);
    if (Object.keys(errors).length > 0) {
      submissionGate.current.leave();
      setFieldErrors(errors);
      focusFirstError(errors);
      return;
    }
    setFieldErrors({});

    if (quoteState.status !== "ready") {
      submissionGate.current.leave();
      setState({
        status: "error",
        message: "Wait for the locked exchange-rate quote before continuing.",
      });
      return;
    }

    if (isQuoteExpired(quoteState.quote)) {
      submissionGate.current.leave();
      setState({
        status: "error",
        message: "The exchange-rate quote expired. Refresh the rate and try again.",
      });
      return;
    }

    if (!idempotencyKey.current) {
      idempotencyKey.current = createIdempotencyKey();
    }
    setState({ status: "submitting" });

    const customFieldResponses: Record<string, string | string[]> = {};
    const uploads: Record<string, string> = {};

    try {
      for (const field of customFields) {
        if (isFileField(field.type)) {
          const existing = fileStates[field.id];
          let uploadId = existing?.uploadId;
          if (!uploadId && existing?.file) {
            uploadId = await uploadFileForField(field, existing.file);
          }
          if (!uploadId) {
            if (field.required) {
              submissionGate.current.leave();
              setState({ status: "error", message: `"${field.label}" requires a file upload.` });
              return;
            }
            continue;
          }
          uploads[field.id] = uploadId;
          continue;
        }

        if (field.type === "checkbox") {
          const values = form.getAll(`customField:${field.id}`).map((v) => String(v).trim()).filter(Boolean);
          if (values.length > 0) customFieldResponses[field.id] = values;
          continue;
        }

        const value = String(form.get(`customField:${field.id}`) ?? "").trim();
        if (value) customFieldResponses[field.id] = value;
      }
    } catch (error) {
      submissionGate.current.leave();
      setState({
        status: "error",
        message: error instanceof Error ? error.message : "A file upload failed. Please try again.",
      });
      return;
    }

    const result = await publicApiFetch<CheckoutInitialization>(
      `/api/v1/public/payment-links/${encodeURIComponent(linkCode)}/checkout`,
      {
        body: {
          name: String(form.get("name") ?? "").trim(),
          email: String(form.get("email") ?? "").trim(),
          phone: String(form.get("phone") ?? "").trim() || undefined,
          customFields: customFieldResponses,
          uploads,
          currency: quoteState.quote.currency,
          fxQuoteId: quoteState.quote.id,
        },
        headers: { "Idempotency-Key": idempotencyKey.current },
      },
    );

    if (!result.ok) {
      submissionGate.current.leave();
      setState({ status: "error", message: result.message });
      if (result.code === "fx_quote_expired" || result.code === "fx_quote_invalid") {
        // Drop the stale quote but keep an error state so the "Try again"
        // refresh control is rendered. An idle state would disable the Pay
        // button with no way to request a new quote.
        setQuoteState({ status: "error", message: result.message });
        setRemainingSeconds(0);
      }
      return;
    }

    if (result.data.checkoutUrl) {
      // Keep the guard closed: the browser is navigating to the provider.
      setState({
        status: "started",
        reference: result.data.reference,
        checkoutUrl: result.data.checkoutUrl,
      });
      window.location.assign(result.data.checkoutUrl);
      return;
    }

    setState({
      status: "started",
      reference: result.data.reference,
      checkoutUrl: null,
    });
  }

  const quote = quoteState.status === "ready" ? quoteState.quote : null;
  const expired = quote ? isQuoteExpired(quote) || remainingSeconds <= 0 : false;
  const enabledCurrencies =
    catalog?.currencies.filter((item) => item.checkoutEnabled) ?? [];
  const submitting = state.status === "submitting";
  // The amount SHONAX charges is the merchant's requested amount. Paystack
  // adds its processing fee on top at checkout when the account passes fees to
  // customers, so the estimate below is informative only and never added here.
  const amountLabel = quote
    ? formatMinorCurrency(quote.convertedAmountMinor, quote.currency)
    : null;
  const estimatedFeeMinor = quote?.estimatedProcessingFeeMinor ?? 0;
  const estimatedTotalMinor = quote?.estimatedTotalMinor ?? null;

  const fieldError = (key: string) =>
    fieldErrors[key] ? (
      <p
        id={`pay-${key}-error`}
        role="alert"
        className="mt-2 text-xs font-medium text-[#d96124]"
      >
        {fieldErrors[key]}
      </p>
    ) : null;

  const header = (
    <div className="flex items-center gap-3 sm:gap-4">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#e2f0e4] text-[#0f3d2a] sm:h-14 sm:w-14">
        <MerchantIcon className="h-6 w-6 sm:h-7 sm:w-7" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xl font-extrabold tracking-tight text-[#0f172a] sm:text-[28px]">
          {businessName || "Secure payment"}
        </p>
        <p className="mt-0.5 text-sm text-[#6b7280] sm:text-[17px]">
          Payment for your order
        </p>
      </div>
    </div>
  );

  const backLink = (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== "undefined") window.history.back();
      }}
      className="mb-8 inline-flex items-center gap-2 text-[15px] font-medium text-[#0a3d26] transition-colors hover:text-[#0e5134] sm:mb-12 sm:text-[17px]"
    >
      <ArrowLeftIcon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" aria-hidden="true" />
      Back to merchant
    </button>
  );

  if (!checkoutAvailable || !catalog) {
    return (
      <div>
        {backLink}
        {header}
        <div className="mt-8 rounded-2xl border border-[#f0d9b8] bg-[#fdf6ea] p-5">
          <h2 className="text-lg font-bold text-[#0f172a]">
            Checkout isn’t available
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#55606f]">
            {providerMessage ??
              "This payment link can be viewed, but online payment is not available right now. No amount has been charged."}
          </p>
        </div>
      </div>
    );
  }

  if (state.status === "started" && !state.checkoutUrl) {
    return (
      <div>
        {backLink}
        {header}
        <div className="mt-8 rounded-2xl border border-[#cfe3d6] bg-[#f1f8f2] p-5 text-sm leading-6 text-[#204d35]">
          <p className="font-bold text-[#0f172a]">
            Payment started — awaiting confirmation
          </p>
          <p className="mt-1">
            Payment reference{" "}
            <span className="font-mono text-xs text-[#0f172a]">{state.reference}</span>{" "}
            has been created and is pending. SHONAX will only show it as paid
            once the payment is confirmed.{" "}
            <a
              href={`/pay/result?reference=${encodeURIComponent(state.reference)}`}
              className="font-semibold underline"
            >
              Check payment status
            </a>
            .
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={submitting}>
      {backLink}
      {header}

      <section aria-labelledby="pay-amount-heading" className="mt-10 sm:mt-14">
        <h2
          id="pay-amount-heading"
          className="text-[15px] font-semibold text-[#55606f] sm:text-lg"
        >
          Payment Amount
        </h2>
        <div className="mt-2 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="break-words text-[36px] font-extrabold leading-none tracking-tight text-[#0a4a2d] sm:text-[60px]">
              {amountLabel ?? formatMinorCurrency(baseAmountMinor, baseCurrency)}
            </p>
            {quote && estimatedFeeMinor > 0 ? (
              <p className="mt-2 text-xs leading-5 text-[#55606f] sm:text-sm">
                Paystack adds an estimated{" "}
                {formatMinorCurrency(estimatedFeeMinor, quote.currency)}{" "}
                processing fee at checkout
                {estimatedTotalMinor !== null
                  ? ` (estimated total ${formatMinorCurrency(estimatedTotalMinor, quote.currency)})`
                  : ""}
                . The final fee is shown on the payment page.
              </p>
            ) : null}
          </div>
          <div className="relative mt-1 shrink-0">
            <label htmlFor="pay-currency" className="sr-only">
              Pay with
            </label>
            <select
              id="pay-currency"
              name="currency"
              value={currency}
              onChange={(event) => handleCurrencyChange(event.target.value)}
              disabled={submitting || enabledCurrencies.length === 0}
              className="appearance-none rounded-lg bg-transparent py-1 pl-1 pr-7 text-[15px] font-semibold text-[#414653] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#0e5134]/30 disabled:cursor-not-allowed disabled:opacity-60 sm:text-lg"
            >
              {enabledCurrencies.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code}
                </option>
              ))}
            </select>
            <ChevronDownIcon
              className="pointer-events-none absolute right-1 top-1/2 h-4 w-4 -translate-y-1/2 text-[#414653]"
              aria-hidden="true"
            />
          </div>
        </div>

        {quoteState.status === "error" ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="text-xs font-medium text-[#d96124]">{quoteState.message}</p>
            <button
              type="button"
              onClick={refreshQuote}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0e5134]/20 px-3 py-1.5 text-xs font-semibold text-[#0a3d26] transition-colors hover:bg-[#e7efea] disabled:opacity-60"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              Try again
            </button>
          </div>
        ) : null}
        {quote && expired ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="text-xs font-medium text-[#d96124]">
              The exchange-rate quote expired.
            </p>
            <button
              type="button"
              onClick={refreshQuote}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0e5134]/20 px-3 py-1.5 text-xs font-semibold text-[#0a3d26] transition-colors hover:bg-[#e7efea]"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              Refresh rate
            </button>
          </div>
        ) : null}
      </section>

      <div className="mt-8 space-y-6 sm:mt-10 sm:space-y-7">
        <div>
          <label
            htmlFor="pay-email"
            className="text-[15px] font-semibold text-[#0f172a] sm:text-[17px]"
          >
            Email Address
            <span className="ml-1 text-[#f04438]">*</span>
          </label>
          <div className="relative mt-2">
            <MailIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#98a1ab]" />
            <input
              id="pay-email"
              name="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              maxLength={254}
              required
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "pay-email-error" : undefined}
              onChange={() => clearFieldError("email")}
              className="h-[52px] w-full rounded-[14px] border border-[#e5e8ec] bg-white pl-11 pr-4 text-[15px] text-[#0f172a] outline-none transition placeholder:text-[#9aa3ad] focus:border-[#0e5134] focus:ring-2 focus:ring-[#0e5134]/15 disabled:cursor-not-allowed disabled:bg-[#f7f7f5] disabled:opacity-70 sm:h-[60px] sm:text-[17px]"
            />
          </div>
          {fieldError("email")}
        </div>

        {collectPhone ? (
          <div>
            <label
              htmlFor="pay-phone"
              className="text-[15px] font-semibold text-[#0f172a] sm:text-[17px]"
            >
              Phone Number
              <span className="ml-1 text-[#f04438]">*</span>
            </label>
            <div className="relative mt-2">
              <PhoneIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#98a1ab]" />
              <input
                id="pay-phone"
                name="phone"
                type="tel"
                placeholder="0801234 5678"
                autoComplete="tel"
                inputMode="tel"
                maxLength={40}
                required
                disabled={submitting}
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? "pay-phone-error" : undefined}
                onChange={() => clearFieldError("phone")}
                className="h-[52px] w-full rounded-[14px] border border-[#e5e8ec] bg-white pl-11 pr-4 text-[15px] text-[#0f172a] outline-none transition placeholder:text-[#9aa3ad] focus:border-[#0e5134] focus:ring-2 focus:ring-[#0e5134]/15 disabled:cursor-not-allowed disabled:bg-[#f7f7f5] disabled:opacity-70 sm:h-[60px] sm:text-[17px]"
              />
            </div>
            {fieldError("phone")}
          </div>
        ) : null}

        <div>
          <label
            htmlFor="pay-name"
            className="text-[15px] font-semibold text-[#0f172a] sm:text-[17px]"
          >
            Full Name
            {collectName ? (
              <span className="ml-1 text-[#f04438]">*</span>
            ) : (
              <span className="ml-1 font-normal text-[#8a8f99]">(optional)</span>
            )}
          </label>
          <div className="relative mt-2">
            <UserRoundIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#98a1ab]" />
            <input
              id="pay-name"
              name="name"
              placeholder="Enter your full name"
              autoComplete="name"
              maxLength={120}
              required={collectName}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "pay-name-error" : undefined}
              onChange={() => clearFieldError("name")}
              className="h-[52px] w-full rounded-[14px] border border-[#e5e8ec] bg-white pl-11 pr-4 text-[15px] text-[#0f172a] outline-none transition placeholder:text-[#9aa3ad] focus:border-[#0e5134] focus:ring-2 focus:ring-[#0e5134]/15 disabled:cursor-not-allowed disabled:bg-[#f7f7f5] disabled:opacity-70 sm:h-[60px] sm:text-[17px]"
            />
          </div>
          {fieldError("name")}
        </div>

        {customFields.map((field) => (
          <GuestCustomField
            key={field.id}
            field={field}
            disabled={submitting}
            fileState={fileStates[field.id]}
            error={fieldErrors[field.id]}
            onClearError={() => clearFieldError(field.id)}
            onFileChange={(file) => handleFileChange(field, file)}
          />
        ))}
      </div>

      {state.status === "error" ? (
        <div
          aria-live="polite"
          className="mt-6 rounded-2xl border border-[#f4c4a8] bg-[#fdf1e8] px-4 py-3 text-sm leading-6 text-[#8a3c12]"
        >
          {state.message}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={
          submitting ||
          !quote ||
          expired ||
          quoteState.status === "loading"
        }
        className="mt-7 inline-flex h-14 w-full items-center justify-center gap-3 rounded-full bg-[#0e5134] px-6 text-lg font-bold text-white transition-colors hover:bg-[#0b4229] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e5134] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:mt-8 sm:h-[72px] sm:text-[26px]"
      >
        {submitting
          ? "Processing payment…"
          : amountLabel
            ? `Pay ${amountLabel}${estimatedFeeMinor > 0 ? " + fee" : ""}`
            : "Pay"}
        {submitting ? null : (
          <ArrowRightIcon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
        )}
      </button>
    </form>
  );
}

const labelClass = "text-[15px] font-semibold text-[#0f172a] sm:text-[17px]";
const inputClass =
  "mt-2 h-[52px] w-full rounded-[14px] border border-[#e5e8ec] bg-white px-4 text-[15px] text-[#0f172a] outline-none transition placeholder:text-[#9aa3ad] focus:border-[#0e5134] focus:ring-2 focus:ring-[#0e5134]/15 disabled:cursor-not-allowed disabled:bg-[#f7f7f5] disabled:opacity-70 sm:h-[60px] sm:text-[17px]";

function GuestCustomField({
  field,
  disabled,
  fileState,
  error,
  onClearError,
  onFileChange,
}: {
  field: PaymentLinkField;
  disabled: boolean;
  fileState?: FileFieldState;
  error?: string;
  onClearError?: () => void;
  onFileChange: (file: File | null) => void;
}) {
  const errorId = `pay-custom-${field.id}-error`;
  const errorNode = error ? (
    <p id={errorId} role="alert" className="mt-2 text-xs font-medium text-[#d96124]">
      {error}
    </p>
  ) : null;
  const help = field.description ? (
    <p className="mt-1 text-xs leading-5 text-[#8a8f99]">{field.description}</p>
  ) : null;
  const ariaProps = {
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? errorId : undefined,
  };
  const label = (
    <>
      {field.label}
      {field.required ? (
        <span className="ml-1 text-[#f04438]">*</span>
      ) : (
        <span className="ml-1 font-normal text-[#8a8f99]">(optional)</span>
      )}
    </>
  );

  if (field.type === "textarea") {
    return (
      <div>
        <label htmlFor={`pay-custom-${field.id}`} className={labelClass}>
          {label}
        </label>
        {help}
        <textarea
          id={`pay-custom-${field.id}`}
          name={`customField:${field.id}`}
          rows={4}
          placeholder={field.placeholder}
          maxLength={field.maxLength ?? 4000}
          required={field.required}
          disabled={disabled}
          onChange={onClearError}
          {...ariaProps}
          className="mt-2 w-full rounded-[14px] border border-[#e5e8ec] bg-white px-4 py-3 text-[15px] text-[#0f172a] outline-none transition placeholder:text-[#9aa3ad] focus:border-[#0e5134] focus:ring-2 focus:ring-[#0e5134]/15 disabled:bg-[#f7f7f5] disabled:opacity-70 sm:text-[17px]"
        />
        {errorNode}
      </div>
    );
  }

  if (field.type === "select") {
    return (
      <div>
        <label htmlFor={`pay-custom-${field.id}`} className={labelClass}>
          {label}
        </label>
        {help}
        <select
          id={`pay-custom-${field.id}`}
          name={`customField:${field.id}`}
          required={field.required}
          disabled={disabled}
          defaultValue=""
          onChange={onClearError}
          {...ariaProps}
          className={inputClass}
        >
          <option value="" disabled>
            {field.placeholder ?? "Choose an option"}
          </option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        {errorNode}
      </div>
    );
  }

  if (field.type === "radio" || field.type === "checkbox") {
    return (
      <fieldset>
        <legend className={labelClass}>{label}</legend>
        {help}
        <div className="mt-2.5 space-y-2.5">
          {(field.options ?? []).map((option) => (
            <label
              key={option}
              className="flex items-center gap-2.5 text-[15px] text-[#334155] sm:text-[16px]"
            >
              <input
                type={field.type}
                name={`customField:${field.id}`}
                value={option}
                required={field.required && field.type === "radio"}
                disabled={disabled}
                onChange={onClearError}
                {...ariaProps}
                className="h-4 w-4 rounded border-[#c6ccd4] text-[#0e5134] focus:ring-[#0e5134]"
              />
              {option}
            </label>
          ))}
        </div>
        {errorNode}
      </fieldset>
    );
  }

  if (isFileField(field.type)) {
    const maxMb = Math.min(field.maxFileSizeMb ?? 10, 10);
    return (
      <div>
        <label htmlFor={`pay-custom-${field.id}`} className={labelClass}>
          {label}
        </label>
        {help}
        <input
          id={`pay-custom-${field.id}`}
          type="file"
          accept={acceptForField(field)}
          disabled={disabled || fileState?.status === "uploading"}
          onChange={(event) => {
            onClearError?.();
            onFileChange(event.target.files?.[0] ?? null);
          }}
          {...ariaProps}
          className="mt-2 w-full rounded-[14px] border border-[#e5e8ec] bg-white px-4 py-3 text-[15px] text-[#0f172a] outline-none transition file:mr-3 file:rounded-full file:border-0 file:bg-[#e7efea] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#0a3d26] focus:border-[#0e5134] focus:ring-2 focus:ring-[#0e5134]/15 disabled:opacity-70 sm:text-[17px]"
        />
        {errorNode}
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#8a8f99]">
          <UploadIcon className="h-3.5 w-3.5" />
          {`PDF up to ${maxMb} MB.`}
        </p>
        {fileState?.file ? (
          <p
            className={`mt-1 break-all text-xs ${
              fileState.status === "error" ? "text-[#d96124]" : "text-[#0a3d26]"
            }`}
          >
            {fileState.file.name} — {fileState.message ?? fileState.status}
          </p>
        ) : null}
      </div>
    );
  }

  const inputType =
    field.type === "email"
      ? "email"
      : field.type === "tel"
        ? "tel"
        : field.type === "number"
          ? "text"
          : field.type === "date"
            ? "date"
            : "text";

  return (
    <div>
      <label htmlFor={`pay-custom-${field.id}`} className={labelClass}>
        {label}
      </label>
      {help}
      <input
        id={`pay-custom-${field.id}`}
        name={`customField:${field.id}`}
        type={inputType}
        placeholder={
          field.placeholder ??
          (field.type === "number" ? "e.g. 08012345678 or 12/04/2026" : undefined)
        }
        maxLength={
          field.type === "email" ? 254 : field.type === "tel" ? 40 : (field.maxLength ?? 500)
        }
        required={field.required}
        disabled={disabled}
        onChange={onClearError}
        {...ariaProps}
        inputMode={field.type === "tel" ? "tel" : undefined}
        autoComplete={field.type === "email" ? "email" : field.type === "tel" ? "tel" : undefined}
        className={inputClass}
      />
      {errorNode}
    </div>
  );
}
