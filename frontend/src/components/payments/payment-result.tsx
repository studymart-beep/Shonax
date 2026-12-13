"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicPaymentStatus } from "@shonax/backend/contracts";
import { getPublicApiBaseUrl, publicApiFetch } from "@/lib/api/public-client";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Notice } from "@/components/ui/feedback";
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

  // Verified-outcome document (paid receipt or failed/cancelled
  // confirmation), generated server-side from the stored record.
  const apiBase = getPublicApiBaseUrl();
  const documentable =
    status !== undefined &&
    ["successful", "failed", "cancelled", "refunded", "partially_refunded"].includes(
      status,
    );
  const documentUrl =
    documentable && apiBase
      ? `${apiBase}/api/v1/public/payments/${encodeURIComponent(reference)}/receipt.pdf`
      : null;

  return (
    <div className="space-y-5">
      {status === "successful" ? (
        <Notice tone="info" title="Successful payment">
          This payment has been verified. You can download your receipt
          below, and a confirmation email is sent to the address entered at
          checkout where available.
        </Notice>
      ) : status === "failed" ? (
        <Notice tone="warning" title="Failed payment">
          This payment attempt was verified as failed. No successful
          charge was recorded by SHONAX. You can return to the payment
          link and try again.
        </Notice>
      ) : status === "cancelled" ? (
        <Notice tone="warning" title="Cancelled payment">
          This payment was cancelled or abandoned and was not completed.
          No charge was recorded by SHONAX. You can return to the payment
          link and try again.
        </Notice>
      ) : isNotFound ? (
        <Notice tone="warning" title="Payment not found">
          We could not find a payment with this reference, so this payment
          cannot be checked. Check the reference from your checkout and try
          again.
        </Notice>
      ) : !data ? (
        <Notice tone="warning" title="Payment could not be checked">
          We could not check this payment yet. This page keeps trying
          automatically for a while; you can also check again manually.
        </Notice>
      ) : status && TERMINAL.has(status) ? (
        <Notice tone="info" title={`Payment ${statusLabel(status)}`}>
          This payment has reached a final status of {statusLabel(status)}.
          SHONAX shows this status only after server-side verification.
        </Notice>
      ) : (
        <Notice tone="info" title="Waiting for confirmation">
          SHONAX only marks a payment successful once it has been
          confirmed. This page checks automatically; you can also refresh.
        </Notice>
      )}

      {state.status === "error" || state.status === "not_found" ? (
        <p className="rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3 text-sm text-ink/70">
          {state.message}
        </p>
      ) : null}

      <dl className="grid gap-4 rounded-2xl border border-line bg-white p-5 sm:grid-cols-2">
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
            Amount
          </dt>
          <dd className="mt-1 text-lg font-semibold text-brand-text">
            {data
              ? formatMinorCurrency(data.amountMinor, data.currency)
              : "—"}
          </dd>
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
          {checking ? "Checking…" : "Check payment status"}
        </button>
        {data?.paymentLinkCode ? (
          <a
            href={`/pay/${encodeURIComponent(data.paymentLinkCode)}`}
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
            className={buttonClasses("primary", "sm")}
          >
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
