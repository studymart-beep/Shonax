"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicPaymentStatus } from "@shonax/backend/contracts";
import { getPublicApiBaseUrl, publicApiFetch } from "@/lib/api/public-client";
import { buttonClasses } from "@/components/ui/button";
import { Badge } from "@/components/ui/feedback";
import {
  AlertTriangleIcon,
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  RefreshIcon,
  XIcon,
} from "@/components/ui/icons";
import { formatDashboardDate, formatMinorCurrency } from "@/lib/dashboard/format";

type ResultState =
  | { status: "idle"; data: PublicPaymentStatus | null }
  | { status: "checking"; data: PublicPaymentStatus | null }
  | { status: "error"; data: PublicPaymentStatus | null; message: string }
  | { status: "not_found"; data: null; message: string };

const MAX_POLL_ATTEMPTS = 20;
const POLL_INTERVAL_MS = 6_000;
const NOT_FOUND_MESSAGE =
  "We could not find a payment with this reference. Check the reference and try again.";

const TERMINAL = new Set([
  "successful",
  "failed",
  "cancelled",
  "refunded",
  "partially_refunded",
  "disputed",
]);

function statusLabel(status: string): string {
  return status.replace(/_/g, " ");
}

type OutcomeTone =
  | "success"
  | "failed"
  | "cancelled"
  | "refunded"
  | "disputed"
  | "pending"
  | "neutral";

function outcomeFor(status: string | undefined): OutcomeTone {
  if (status === "successful") return "success";
  if (status === "failed") return "failed";
  if (status === "cancelled") return "cancelled";
  if (status === "refunded" || status === "partially_refunded") return "refunded";
  if (status === "disputed") return "disputed";
  if (!status) return "neutral";
  return TERMINAL.has(status) ? "neutral" : "pending";
}

const outcomeStyles: Record<
  OutcomeTone,
  { shell: string; icon: string; title: string; body: string }
> = {
  success: {
    shell: "border-brand/20 bg-brand/[0.05]",
    icon: "bg-brand text-on-brand",
    title: "Payment successful",
    body: "This payment has been verified. Keep your receipt for your records.",
  },
  failed: {
    shell: "border-accent/35 bg-accent/[0.07]",
    icon: "bg-accent-soft text-accent-strong",
    title: "Payment failed",
    body: "This payment attempt was verified as failed and no successful charge was recorded by SHONAX. You can return to the payment link and try again.",
  },
  cancelled: {
    shell: "border-accent/35 bg-accent/[0.07]",
    icon: "bg-accent-soft text-accent-strong",
    title: "Payment cancelled",
    body: "This payment was cancelled or abandoned and was not completed. No charge was recorded by SHONAX. You can return to the payment link and try again.",
  },
  refunded: {
    shell: "border-line bg-ivory/70",
    icon: "bg-brand-soft text-brand-text",
    title: "Payment refunded",
    body: "This payment was collected and has since been refunded in full or in part. The original payment record and receipt are kept. Your bank decides when the refund reaches you.",
  },
  disputed: {
    shell: "border-accent/35 bg-accent/[0.07]",
    icon: "bg-accent-soft text-accent-strong",
    title: "Payment disputed",
    body: "This payment was collected and is now subject to a dispute or chargeback with the customer's bank. The outcome is decided by the banks and card networks, not by SHONAX.",
  },
  pending: {
    shell: "border-brand/15 bg-brand/[0.04]",
    icon: "bg-brand-soft text-brand-text",
    title: "Waiting for confirmation",
    body: "SHONAX only marks a payment successful once it has been confirmed. This page checks automatically; you can also check again manually.",
  },
  neutral: {
    shell: "border-line bg-ivory/60",
    icon: "bg-brand-soft text-brand-text",
    title: "Payment status",
    body: "SHONAX shows this status only after server-side verification.",
  },
};

function OutcomeIcon({ tone }: { tone: OutcomeTone }) {
  if (tone === "success") return <CheckIcon className="h-6 w-6" aria-hidden="true" />;
  if (tone === "failed") return <XIcon className="h-6 w-6" aria-hidden="true" />;
  if (tone === "cancelled" || tone === "disputed")
    return <AlertTriangleIcon className="h-6 w-6" aria-hidden="true" />;
  if (tone === "refunded")
    return <RefreshIcon className="h-6 w-6" aria-hidden="true" />;
  return <ClockIcon className="h-6 w-6" aria-hidden="true" />;
}

export function PaymentResult({
  reference,
  initial,
  initialError,
  initialNotFound = false,
}: {
  reference: string;
  initial: PublicPaymentStatus | null;
  initialError?: string;
  initialNotFound?: boolean;
}) {
  const [state, setState] = useState<ResultState>(() => {
    if (initialNotFound) {
      return {
        status: "not_found",
        data: null,
        message: initialError ?? NOT_FOUND_MESSAGE,
      };
    }
    return initialError
      ? { status: "error", data: initial, message: initialError }
      : { status: "idle", data: initial };
  });
  const [pollEpoch, setPollEpoch] = useState(0);
  const attempts = useRef(0);
  const autoChecked = useRef(false);

  const verify = useCallback(async () => {
    setState((current) => ({ status: "checking", data: current.data }));
    const result = await publicApiFetch<PublicPaymentStatus>(
      `/api/v1/public/payments/${encodeURIComponent(reference)}/verify`,
      { method: "POST", body: {} },
    );

    if (!result.ok) {
      if (result.code === "not_found" || result.status === 404) {
        setState({
          status: "not_found",
          data: null,
          message: result.message || NOT_FOUND_MESSAGE,
        });
        return;
      }
      setState((current) => ({
        status: "error",
        data: current.data,
        message: result.message,
      }));
      return;
    }

    setState({ status: "idle", data: result.data });
  }, [reference]);

  const isNotFound = state.status === "not_found";
  const currentStatus = state.data?.status;

  /**
   * Verify once as soon as the page opens. The server-side read alone
   * cannot discover a payment the provider has already settled, so this
   * avoids showing "pending" until the first poll interval elapses.
   * Deferred a tick so the initial state update does not run inside the
   * effect body.
   */
  useEffect(() => {
    if (autoChecked.current || isNotFound) return;
    if (currentStatus && TERMINAL.has(currentStatus)) return;
    autoChecked.current = true;
    const timer = window.setTimeout(() => void verify(), 0);
    return () => window.clearTimeout(timer);
  }, [currentStatus, isNotFound, verify]);

  useEffect(() => {
    if (isNotFound) return;
    if (currentStatus && TERMINAL.has(currentStatus)) return;

    const timer = window.setInterval(() => {
      attempts.current += 1;
      if (attempts.current > MAX_POLL_ATTEMPTS) {
        window.clearInterval(timer);
        return;
      }
      void verify();
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [currentStatus, isNotFound, pollEpoch, verify]);

  const data = state.data;
  const status = data?.status;
  const checking = state.status === "checking";
  const tone = isNotFound ? "neutral" : outcomeFor(status);
  const styles = outcomeStyles[tone];
  const heading = isNotFound ? "Payment not found" : styles.title;
  const body = isNotFound
    ? "We could not find a payment with this reference, so this payment cannot be checked. Check the reference from your checkout and try again."
    : styles.body;

  // Verified-outcome document (paid receipt or failed/cancelled
  // confirmation), generated server-side from the stored record.
  const apiBase = getPublicApiBaseUrl();
  const documentable =
    status !== undefined &&
    [
      "successful",
      "failed",
      "cancelled",
      "refunded",
      "partially_refunded",
      "disputed",
    ].includes(status);
  const documentUrl =
    documentable && apiBase
      ? `${apiBase}/api/v1/public/payments/${encodeURIComponent(reference)}/receipt.pdf`
      : null;

  return (
    <div className="space-y-6">
      <div className={`flex items-start gap-4 rounded-2xl border p-5 ${styles.shell}`}>
        <span
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${styles.icon}`}
        >
          <OutcomeIcon tone={tone} />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold tracking-tight text-brand-text">
            {heading}
          </h2>
          <p className="mt-1 text-sm leading-6 text-ink/70">{body}</p>
        </div>
      </div>

      {state.status === "error" || state.status === "not_found" ? (
        <p
          role="alert"
          className="rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3 text-sm text-ink/70"
        >
          {state.message}
        </p>
      ) : null}

      <dl className="grid gap-5 rounded-2xl border border-line bg-white p-5 sm:grid-cols-2">
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Status
          </dt>
          <dd className="mt-1">
            <Badge
              tone={
                status === "successful"
                  ? "neutral"
                  : status === "failed" || status === "cancelled"
                    ? "accent"
                    : "muted"
              }
            >
              {status
                ? statusLabel(status)
                : isNotFound
                  ? "Not found"
                  : "Could not be checked"}
            </Badge>
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Reference
          </dt>
          <dd className="mt-1 break-all font-mono text-xs text-ink/70">
            {reference}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            {data?.chargedAmountMinor ? "Total paid" : "Amount"}
          </dt>
          <dd className="mt-1 text-lg font-extrabold text-brand-text">
            {data
              ? formatMinorCurrency(
                  data.chargedAmountMinor ?? data.amountMinor,
                  data.currency,
                )
              : "—"}
          </dd>
          {data?.chargedAmountMinor &&
          data.chargedAmountMinor !== data.amountMinor ? (
            <p className="text-xs text-ink/50">
              {formatMinorCurrency(data.amountMinor, data.currency)} merchant amount
              {data.processingFeeMinor
                ? ` + ${formatMinorCurrency(data.processingFeeMinor, data.currency)} processing fee`
                : ""}
            </p>
          ) : null}
          {data?.baseCurrency &&
          data.baseAmountMinor !== null &&
          data.baseCurrency !== data.currency ? (
            <p className="text-xs text-ink/50">
              {formatMinorCurrency(data.baseAmountMinor, data.baseCurrency)} listed
              price
            </p>
          ) : null}
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Payment for
          </dt>
          <dd className="mt-1 text-sm font-medium text-ink">
            {data?.paymentLinkTitle ?? "SHONAX payment"}
          </dd>
          {data?.businessName ? (
            <p className="text-xs text-ink/50">{data.businessName}</p>
          ) : null}
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Payment method
          </dt>
          <dd className="mt-1 text-sm text-ink/70">
            {data?.paymentMethod ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Created
          </dt>
          <dd className="mt-1 text-sm text-ink/70">
            {data ? formatDashboardDate(data.createdAt) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Verified
          </dt>
          <dd className="mt-1 text-sm text-ink/70">
            {data?.verifiedAt ? formatDashboardDate(data.verifiedAt) : "Not yet"}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            attempts.current = 0;
            setPollEpoch((current) => current + 1);
            void verify();
          }}
          disabled={checking}
          className={buttonClasses("primary", "sm")}
        >
          <RefreshIcon className="h-3.5 w-3.5" />
          {checking ? "Checking…" : "Check payment status"}
        </button>
        {data?.paymentLinkSlug || data?.paymentLinkCode ? (
          <a
            href={
              data.paymentLinkSlug
                ? `/p/${encodeURIComponent(data.paymentLinkSlug)}`
                : `/pay/${encodeURIComponent(data.paymentLinkCode!)}`
            }
            className={buttonClasses("secondary", "sm")}
          >
            {status === "failed" || status === "cancelled"
              ? "Try again"
              : "Return to payment link"}
          </a>
        ) : null}
        {documentUrl ? (
          <a
            href={documentUrl}
            download
            className={buttonClasses("secondary", "sm")}
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            {status === "successful" ||
            status === "refunded" ||
            status === "partially_refunded"
              ? "Download receipt"
              : "Download confirmation"}
          </a>
        ) : null}
      </div>
    </div>
  );
}
