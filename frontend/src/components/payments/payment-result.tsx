"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicPaymentStatus } from "@shonax/backend/contracts";
import { publicApiFetch } from "@/lib/api/public-client";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Notice } from "@/components/ui/feedback";
import { formatDashboardDate, formatMinorCurrency } from "@/lib/dashboard/format";

type ResultState =
  | { status: "idle"; data: PublicPaymentStatus | null }
  | { status: "checking"; data: PublicPaymentStatus | null }
  | { status: "error"; data: PublicPaymentStatus | null; message: string };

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
}: {
  reference: string;
  initial: PublicPaymentStatus | null;
  initialError?: string;
}) {
  const [state, setState] = useState<ResultState>(
    initialError
      ? { status: "error", data: initial, message: initialError }
      : { status: "idle", data: initial },
  );
  const attempts = useRef(0);

  const verify = useCallback(async () => {
    setState((current) => ({ status: "checking", data: current.data }));
    const result = await publicApiFetch<PublicPaymentStatus>(
      `/api/v1/public/payments/${encodeURIComponent(reference)}/verify`,
      { method: "POST", body: {} },
    );

    if (!result.ok) {
      setState((current) => ({
        status: "error",
        data: current.data,
        message: result.message,
      }));
      return;
    }

    setState({ status: "idle", data: result.data });
  }, [reference]);

  useEffect(() => {
    const currentStatus = state.data?.status;
    if (!currentStatus || TERMINAL.has(currentStatus)) return;

    const timer = window.setInterval(() => {
      attempts.current += 1;
      if (attempts.current > 20) {
        window.clearInterval(timer);
        return;
      }
      void verify();
    }, 6_000);

    return () => window.clearInterval(timer);
  }, [state.data?.status, verify]);

  const data = state.data;
  const status = data?.status ?? "pending";
  const checking = state.status === "checking";

  return (
    <div className="space-y-5">
      {status === "successful" ? (
        <Notice tone="info" title="Payment confirmed">
          The payment provider verified this payment. Your receipt email is sent
          to the address entered at checkout.
        </Notice>
      ) : status === "failed" || status === "cancelled" ? (
        <Notice tone="warning" title="Payment not completed">
          The provider did not confirm this payment. No successful charge was
          recorded by SHONAX. You can return to the payment link and try again.
        </Notice>
      ) : (
        <Notice tone="info" title="Waiting for provider confirmation">
          SHONAX only marks a payment successful after server-side provider
          verification. This page checks automatically; you can also refresh.
        </Notice>
      )}

      {state.status === "error" ? (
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
              {statusLabel(status)}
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
          onClick={() => void verify()}
          disabled={checking}
          className={buttonClasses("primary", "sm")}
        >
          {checking ? "Checking with provider…" : "Check payment status"}
        </button>
        {data?.paymentLinkCode ? (
          <a
            href={`/pay/${encodeURIComponent(data.paymentLinkCode)}`}
            className={buttonClasses("secondary", "sm")}
          >
            Return to payment link
          </a>
        ) : null}
      </div>
    </div>
  );
}
