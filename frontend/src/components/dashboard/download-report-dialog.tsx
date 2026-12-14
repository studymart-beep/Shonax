"use client";

import { useEffect, useState } from "react";
import type { PaymentStatus } from "@shonax/backend/contracts";
import { buttonClasses } from "@/components/ui/button";
import { XIcon } from "@/components/ui/icons";
import {
  DEFAULT_REPORT_STATUSES,
  DEFAULT_TRANSACTION_COLUMNS,
  REPORT_STATUS_OPTIONS,
  REPORT_TRANSACTION_COLUMNS,
  isMonetaryColumn,
  type CustomerFieldOption,
} from "@/lib/payments/report";

function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((entry) => entry !== value)
    : [...list, value];
}

function CheckOption({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex items-start gap-2 text-sm text-ink/80">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#0b6b2c] disabled:opacity-50"
      />
      <span className="min-w-0 break-words">{label}</span>
    </label>
  );
}

function GroupHeader({
  title,
  hint,
  onSelectAll,
  onClear,
}: {
  title: string;
  hint?: string;
  onSelectAll: () => void;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-sm font-bold text-ink">{title}</h3>
        {hint ? <p className="mt-0.5 text-xs text-ink/55">{hint}</p> : null}
      </div>
      <div className="flex items-center gap-3 text-xs font-semibold">
        <button type="button" onClick={onSelectAll} className="text-brand-text hover:underline">
          Select all
        </button>
        <button type="button" onClick={onClear} className="text-ink/55 hover:text-ink">
          Clear
        </button>
      </div>
    </div>
  );
}

/**
 * Merchant-configured per-link report download.
 *
 * The backend re-validates every status, field and column; this dialog only
 * builds a convenient request and shows real errors.
 */
export function DownloadReportDialog({
  linkId,
  linkTitle,
  customerFields,
  onClose,
}: {
  linkId: string;
  linkTitle: string;
  customerFields: CustomerFieldOption[];
  onClose: () => void;
}) {
  const [format, setFormat] = useState<"pdf" | "xlsx">("pdf");
  const [statuses, setStatuses] = useState<PaymentStatus[]>(DEFAULT_REPORT_STATUSES);
  const [selectedCustomerFields, setSelectedCustomerFields] = useState<string[]>(
    () => customerFields.map((field) => field.id),
  );
  const [columns, setColumns] = useState<string[]>(DEFAULT_TRANSACTION_COLUMNS);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  const currencyLocked = columns.some(isMonetaryColumn);

  function toggleColumn(id: string) {
    setColumns((current) => {
      let next = toggleValue(current, id);
      if (next.some(isMonetaryColumn) && !next.includes("currency")) {
        next = [...next, "currency"];
      }
      return next;
    });
  }

  async function download() {
    setError("");
    setSuccess("");

    if (statuses.length === 0) {
      setError("Select at least one payment status.");
      return;
    }
    if (selectedCustomerFields.length === 0 && columns.length === 0) {
      setError("Select at least one customer field or transaction column.");
      return;
    }

    setPending(true);
    try {
      const response = await fetch(
        `/dashboard/payment-links/${encodeURIComponent(linkId)}/export`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            format,
            statuses,
            customerFields: selectedCustomerFields,
            transactionColumns: columns,
          }),
        },
      );

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        throw new Error(
          payload?.error?.message ??
            "The report could not be generated. Nothing was downloaded.",
        );
      }

      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") ?? "";
      const match = /filename="?([^";]+)"?/i.exec(disposition);
      const filename =
        match?.[1] ?? `shonax-report.${format === "pdf" ? "pdf" : "xlsx"}`;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setSuccess("Report generated. Your download has started.");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The report could not be generated. Nothing was downloaded.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pending) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="download-report-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-[0_30px_80px_-30px_rgba(16,61,50,0.55)] sm:rounded-3xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="download-report-title" className="text-lg font-bold tracking-[-0.01em] text-ink">
              Download Report
            </h2>
            <p className="mt-0.5 break-words text-sm text-ink/60">{linkTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            aria-label="Close download report dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink/55 transition-colors hover:bg-ivory hover:text-ink disabled:opacity-50"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          <section>
            <h3 className="text-sm font-bold text-ink">File format</h3>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  { id: "pdf", label: "PDF", hint: "Printable document" },
                  { id: "xlsx", label: "Excel (.xlsx)", hint: "Spreadsheet" },
                ] as const
              ).map((option) => (
                <label
                  key={option.id}
                  className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 transition-colors ${
                    format === option.id
                      ? "border-brand bg-brand/[0.05]"
                      : "border-line hover:bg-ivory/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="report-format"
                    value={option.id}
                    checked={format === option.id}
                    onChange={() => setFormat(option.id)}
                    disabled={pending}
                    className="mt-0.5 h-4 w-4 accent-[#0b6b2c]"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-ink">{option.label}</span>
                    <span className="block text-xs text-ink/50">{option.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="border-t border-line pt-5">
            <GroupHeader
              title="Payment statuses"
              hint="Uses the status stored by the backend. Refunds have their own statuses."
              onSelectAll={() => setStatuses(REPORT_STATUS_OPTIONS.map((option) => option.id))}
              onClear={() => setStatuses([])}
            />
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {REPORT_STATUS_OPTIONS.map((option) => (
                <CheckOption
                  key={option.id}
                  label={option.label}
                  checked={statuses.includes(option.id)}
                  disabled={pending}
                  onChange={() => setStatuses((current) => toggleValue(current, option.id))}
                />
              ))}
            </div>
          </section>

          <section className="border-t border-line pt-5">
            <GroupHeader
              title="Customer fields"
              hint="Only fields collected by this link are listed."
              onSelectAll={() => setSelectedCustomerFields(customerFields.map((field) => field.id))}
              onClear={() => setSelectedCustomerFields([])}
            />
            {customerFields.length === 0 ? (
              <p className="mt-3 rounded-xl bg-ivory/70 px-3 py-2 text-xs text-ink/55">
                This link does not collect any customer fields.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {customerFields.map((field) => (
                  <CheckOption
                    key={field.id}
                    label={field.label}
                    checked={selectedCustomerFields.includes(field.id)}
                    disabled={pending}
                    onChange={() =>
                      setSelectedCustomerFields((current) => toggleValue(current, field.id))
                    }
                  />
                ))}
              </div>
            )}
          </section>

          <section className="border-t border-line pt-5">
            <GroupHeader
              title="Transaction columns"
              hint="Payment data included for every record."
              onSelectAll={() => setColumns(REPORT_TRANSACTION_COLUMNS.map((column) => column.id))}
              onClear={() => setColumns([])}
            />
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {REPORT_TRANSACTION_COLUMNS.map((column) => (
                <CheckOption
                  key={column.id}
                  label={
                    column.id === "currency" && currencyLocked
                      ? `${column.label} (required with amounts)`
                      : column.label
                  }
                  checked={columns.includes(column.id)}
                  disabled={pending || (column.id === "currency" && currencyLocked)}
                  onChange={() => toggleColumn(column.id)}
                />
              ))}
            </div>
          </section>

          {error ? (
            <p role="alert" className="rounded-xl border border-accent/35 bg-accent/[0.08] px-3 py-2.5 text-sm text-ink">
              {error}
            </p>
          ) : null}
          {success ? (
            <p role="status" className="rounded-xl border border-brand/20 bg-brand/[0.06] px-3 py-2.5 text-sm text-brand-text">
              {success}
            </p>
          ) : null}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className={buttonClasses("secondary", "md", "w-full sm:w-auto")}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={download}
            disabled={pending}
            className={buttonClasses("primary", "md", "w-full sm:w-auto")}
          >
            {pending ? "Generating…" : "Download Report"}
          </button>
        </div>
      </div>
    </div>
  );
}
