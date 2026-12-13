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
  formatCountdown,
  formatRate,
  isQuoteExpired,
  secondsUntil,
} from "@/lib/payments/checkout";
import { formatMinorCurrency } from "@/lib/dashboard/format";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/form-field";
import { RefreshIcon, UploadIcon } from "@/components/ui/icons";
import {
  acceptForField,
  guessMimeTypeFromName,
  isFileField,
} from "@/lib/payments/field-types";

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

function formatRateTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "unknown";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(date);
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
  const [state, setState] = useState<CheckoutState>({ status: "idle" });
  const [currency, setCurrency] = useState<string>(() =>
    catalog ? (defaultChargeCurrency(catalog, baseCurrency) ?? "") : "",
  );
  const [quoteState, setQuoteState] = useState<QuoteState>({ status: "idle" });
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

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checkoutAvailable || state.status === "submitting") return;

    if (quoteState.status !== "ready") {
      setState({
        status: "error",
        message: "Wait for the locked exchange-rate quote before continuing.",
      });
      return;
    }

    if (isQuoteExpired(quoteState.quote)) {
      setState({
        status: "error",
        message: "The exchange-rate quote expired. Refresh the rate and try again.",
      });
      return;
    }

    const form = new FormData(event.currentTarget);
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
      setState({ status: "error", message: result.message });
      if (result.code === "fx_quote_expired" || result.code === "fx_quote_invalid") {
        setQuoteState({ status: "idle" });
        setRemainingSeconds(0);
      }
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

    setState({
      status: "started",
      reference: result.data.reference,
      checkoutUrl: null,
    });
  }

  if (!checkoutAvailable || !catalog) {
    return (
      <Notice tone="warning" title="Online checkout is not available yet">
        {providerMessage ??
          "This payment link can be viewed, but online payment is not available right now. No amount has been charged."}
      </Notice>
    );
  }

  if (state.status === "started" && !state.checkoutUrl) {
    return (
      <Notice tone="info" title="Payment started — awaiting confirmation">
        Payment reference{" "}
        <span className="font-mono text-xs text-ink">{state.reference}</span> has
        been created and is pending. SHONAX will only show it as paid once
        the payment is confirmed.{" "}
        <a
          href={`/pay/result?reference=${encodeURIComponent(state.reference)}`}
          className="font-semibold underline"
        >
          Check payment status
        </a>
        .
      </Notice>
    );
  }

  const quote = quoteState.status === "ready" ? quoteState.quote : null;
  const expired = quote ? isQuoteExpired(quote) || remainingSeconds <= 0 : false;
  const enabledCurrencies = catalog.currencies.filter(
    (item) => item.checkoutEnabled,
  );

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
          label={collectName ? "Full name" : "Full name (optional)"}
          placeholder="Your full name"
          autoComplete="name"
          maxLength={120}
          required={collectName}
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
      {collectPhone ? (
        <TextField
          id="pay-phone"
          name="phone"
          type="tel"
          label="Phone number"
          placeholder="Your phone number"
          autoComplete="tel"
          maxLength={40}
          required
          disabled={state.status === "submitting"}
        />
      ) : null}

      {customFields.map((field) => (
        <GuestCustomField
          key={field.id}
          field={field}
          disabled={state.status === "submitting"}
          fileState={fileStates[field.id]}
          onFileChange={(file) => handleFileChange(field, file)}
        />
      ))}

      <div className="rounded-2xl border border-line bg-ivory/50 p-4">
        <label htmlFor="pay-currency" className="text-sm font-medium text-ink">
          Pay with
        </label>
        <select
          id="pay-currency"
          name="currency"
          value={currency}
          onChange={(event) => handleCurrencyChange(event.target.value)}
          disabled={state.status === "submitting" || enabledCurrencies.length === 0}
          className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
        >
          {enabledCurrencies.map((item) => (
            <option key={item.code} value={item.code}>
              {item.code} — {item.name}
            </option>
          ))}
        </select>

        <div className="mt-4 rounded-xl bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-ink/60">Listed price</span>
            <span className="text-sm font-medium text-ink">
              {formatMinorCurrency(baseAmountMinor, baseCurrency)}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-xs text-ink/60">Amount to charge</span>
            {quoteState.status === "loading" ? (
              <span className="text-sm font-medium text-ink/55">
                Fetching rate…
              </span>
            ) : quote && !expired ? (
              <span className="text-lg font-semibold text-brand-text">
                {formatMinorCurrency(quote.convertedAmountMinor, quote.currency)}
              </span>
            ) : (
              <span className="text-sm font-medium text-ink/55">—</span>
            )}
          </div>
          {quote ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-[11px] text-ink/55">
              <span>
                {quote.currency === quote.baseCurrency
                  ? "No conversion — charged in the pricing currency."
                  : formatRate(quote.rate, quote.baseCurrency, quote.currency)}
              </span>
              <span>
                {expired
                  ? "Quote expired"
                  : `Locked for ${formatCountdown(remainingSeconds)}`}
              </span>
            </div>
          ) : null}
          {quote ? (
            <p className="mt-1 text-[11px] text-ink/45">
              Reference rate from {quote.source} at{" "}
              {formatRateTimestamp(quote.sourceTimestamp)}. Daily reference
              rates are not live market rates.
            </p>
          ) : null}
        </div>

        {quoteState.status === "error" ? (
          <p className="mt-2 text-xs text-accent-strong">{quoteState.message}</p>
        ) : null}
        {quote && expired ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={refreshQuote}
              className={buttonClasses("secondary", "sm")}
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              Refresh rate
            </button>
          </div>
        ) : !quote && quoteState.status !== "loading" ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={refreshQuote}
              disabled={state.status === "submitting" || !currency}
              className={buttonClasses("secondary", "sm")}
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              Try again
            </button>
          </div>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={
          state.status === "submitting" ||
          !quote ||
          expired ||
          quoteState.status === "loading"
        }
        className={buttonClasses("primary", "lg", "w-full")}
      >
        {state.status === "submitting"
          ? "Starting secure checkout…"
          : quote
            ? `Pay ${formatMinorCurrency(quote.convertedAmountMinor, quote.currency)}`
            : "Continue to secure payment"}
      </button>

      <p className="text-center text-xs leading-6 text-ink/60">
        The final amount is locked by SHONAX and cannot be changed in
        this browser. SHONAX never stores your card details.
      </p>
    </form>
  );
}


function GuestCustomField({
  field,
  disabled,
  fileState,
  onFileChange,
}: {
  field: PaymentLinkField;
  disabled: boolean;
  fileState?: FileFieldState;
  onFileChange: (file: File | null) => void;
}) {
  const label = field.required ? field.label : `${field.label} (optional)`;
  const inputClass =
    "mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-60";
  const help = field.description ? (
    <p className="mt-1 text-xs leading-5 text-ink/55">{field.description}</p>
  ) : null;

  if (field.type === "textarea") {
    return (
      <div>
        <label htmlFor={`pay-custom-${field.id}`} className="text-sm font-medium text-ink/70">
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
          className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-60"
        />
      </div>
    );
  }

  if (field.type === "select") {
    return (
      <div>
        <label htmlFor={`pay-custom-${field.id}`} className="text-sm font-medium text-ink/70">
          {label}
        </label>
        {help}
        <select
          id={`pay-custom-${field.id}`}
          name={`customField:${field.id}`}
          required={field.required}
          disabled={disabled}
          defaultValue=""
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
      </div>
    );
  }

  if (field.type === "radio" || field.type === "checkbox") {
    return (
      <fieldset>
        <legend className="text-sm font-medium text-ink/70">{label}</legend>
        {help}
        <div className="mt-2 space-y-2">
          {(field.options ?? []).map((option) => (
            <label key={option} className="flex items-center gap-2.5 text-sm text-ink/75">
              <input
                type={field.type}
                name={`customField:${field.id}`}
                value={option}
                required={field.required && field.type === "radio"}
                disabled={disabled}
                className="h-4 w-4 rounded border-line text-brand-text focus:ring-brand"
              />
              {option}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  if (isFileField(field.type)) {
    const maxMb = Math.min(field.maxFileSizeMb ?? 10, 10);
    return (
      <div>
        <label htmlFor={`pay-custom-${field.id}`} className="text-sm font-medium text-ink/70">
          {label}
        </label>
        {help}
        <input
          id={`pay-custom-${field.id}`}
          type="file"
          accept={acceptForField(field)}
          disabled={disabled || fileState?.status === "uploading"}
          onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
          className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-60"
        />
        <p className="mt-1 flex items-center gap-1.5 text-xs text-ink/55">
          <UploadIcon className="h-3.5 w-3.5" />
          {`PDF up to ${maxMb} MB.`}
        </p>
        {fileState?.file ? (
          <p className={`mt-1 break-all text-xs ${fileState.status === "error" ? "text-accent-strong" : "text-brand-text"}`}>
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
          ? "number"
          : field.type === "date"
            ? "date"
            : "text";

  return (
    <div>
      <TextField
        id={`pay-custom-${field.id}`}
        name={`customField:${field.id}`}
        type={inputType}
        label={label}
        placeholder={field.placeholder}
        maxLength={
          field.type === "email" ? 254 : field.type === "tel" ? 40 : (field.maxLength ?? 500)
        }
        required={field.required}
        disabled={disabled}
        inputMode={field.type === "number" ? "decimal" : field.type === "tel" ? "tel" : undefined}
        autoComplete={field.type === "email" ? "email" : field.type === "tel" ? "tel" : undefined}
      />
      {help}
    </div>
  );
}
