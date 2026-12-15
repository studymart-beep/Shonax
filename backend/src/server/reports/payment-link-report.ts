import type {
  PaymentLink,
  PaymentLinkField,
  PaymentStatus,
} from "../../contracts/index.js";
import {
  PAYMENT_REPORT_STANDARD_FIELDS,
  PAYMENT_REPORT_TRANSACTION_COLUMNS,
  PAYMENT_STATUS_LABELS,
} from "../../contracts/index.js";
import { currencyMinorUnit } from "../payments/currency-service.js";
import type {
  CheckoutSubmissionSnapshot,
  PaymentLinkExportPayment,
} from "../data/types.js";

export type ReportColumnKind = "text" | "amount" | "currency" | "date" | "status";

export type ReportColumn = {
  id: string;
  label: string;
  group: "transaction" | "customer";
  kind: ReportColumnKind;
};

export type ReportRow = {
  paymentId: string;
  /** Currency of the payment, available even when the currency column is hidden. */
  currency: string;
  values: Array<string | number | null>;
};

export type PaymentReport = {
  linkTitle: string;
  linkCode: string;
  statuses: PaymentStatus[];
  generatedAt: Date;
  columns: ReportColumn[];
  rows: ReportRow[];
};

export type CustomerFieldOption = {
  id: string;
  label: string;
  type: string;
  source: "standard" | "custom";
};

export function customCustomerFieldId(fieldId: string): string {
  return `custom.${fieldId}`;
}

function isCustomCustomerFieldId(id: string): boolean {
  return id.startsWith("custom.");
}

function fieldIdFromCustomerField(id: string): string {
  return id.slice("custom.".length);
}

function answerText(value: string | string[] | null | undefined): string {
  if (Array.isArray(value)) return value.join(", ");
  return value ?? "";
}

function majorAmount(amountMinor: number, currency: string): number {
  return amountMinor / 10 ** currencyMinorUnit(currency);
}

/**
 * Available customer fields for one link.
 *
 * The link's current definitions come first (merchant order). Historical
 * submission snapshots add fields that were collected earlier and later
 * removed, so old records stay exportable with their real labels.
 */
export function buildCustomerFieldCatalog(
  link: PaymentLink,
  submissions: CheckoutSubmissionSnapshot[],
): CustomerFieldOption[] {
  const fields: CustomerFieldOption[] = [];

  const hasName =
    link.collectName || submissions.some((submission) => Boolean(submission.customerName));
  const hasEmail =
    link.collectEmail || submissions.some((submission) => Boolean(submission.customerEmail));
  const hasPhone =
    link.collectPhone || submissions.some((submission) => Boolean(submission.customerPhone));

  for (const standard of PAYMENT_REPORT_STANDARD_FIELDS) {
    if (standard.id === "customer.name" && !hasName) continue;
    if (standard.id === "customer.email" && !hasEmail) continue;
    if (standard.id === "customer.phone" && !hasPhone) continue;
    fields.push({
      id: standard.id,
      label: standard.label,
      type: "standard",
      source: "standard",
    });
  }

  const seen = new Set<string>();
  for (const field of link.customFields) {
    if (seen.has(field.id)) continue;
    seen.add(field.id);
    fields.push({
      id: customCustomerFieldId(field.id),
      label: field.label,
      type: field.type,
      source: "custom",
    });
  }

  // Newest snapshot first: the most recent label wins for removed fields.
  for (const submission of submissions) {
    for (const field of submission.fieldSnapshot) {
      if (seen.has(field.id)) continue;
      seen.add(field.id);
      fields.push({
        id: customCustomerFieldId(field.id),
        label: field.label,
        type: field.type,
        source: "custom",
      });
    }
  }

  return fields;
}

export function transactionColumnCatalog(): ReportColumn[] {
  return PAYMENT_REPORT_TRANSACTION_COLUMNS.map((column) => ({
    id: column.id,
    label: column.label,
    group: "transaction" as const,
    kind:
      column.id === "amount" ||
      column.id === "refundedAmount" ||
      column.id === "netAmount" ||
      column.id === "commission"
        ? ("amount" as const)
        : column.id === "currency"
          ? ("currency" as const)
          : column.id === "status"
            ? ("status" as const)
            : column.id === "createdAt" || column.id === "verifiedAt"
              ? ("date" as const)
              : ("text" as const),
  }));
}

export type BuildPaymentReportInput = {
  link: PaymentLink;
  payments: PaymentLinkExportPayment[];
  submissions: CheckoutSubmissionSnapshot[];
  statuses: PaymentStatus[];
  customerFieldIds: string[];
  transactionColumnIds: string[];
  generatedAt?: Date;
};

export function buildPaymentReport(input: BuildPaymentReportInput): PaymentReport {
  const catalog = buildCustomerFieldCatalog(input.link, input.submissions);
  const catalogById = new Map(catalog.map((field) => [field.id, field]));
  const transactionById = new Map(
    transactionColumnCatalog().map((column) => [column.id, column]),
  );

  const customerColumns: ReportColumn[] = input.customerFieldIds.map((id) => {
    const field = catalogById.get(id);
    if (!field) {
      throw new Error(`Customer field ${id} is not collected by this payment link.`);
    }
    return {
      id: field.id,
      label: field.label,
      group: "customer",
      kind: "text",
    };
  });

  const transactionColumns: ReportColumn[] = input.transactionColumnIds.map((id) => {
    const column = transactionById.get(id);
    if (!column) throw new Error(`Transaction column ${id} is not supported.`);
    return column;
  });

  // Transaction fields come first, then customer fields, so the two groups
  // are visually distinct in both exports.
  const columns = [...transactionColumns, ...customerColumns];

  const submissionByPayment = new Map<string, CheckoutSubmissionSnapshot>();
  for (const submission of input.submissions) {
    // The store orders newest first; keep the latest snapshot per payment.
    if (!submissionByPayment.has(submission.paymentId)) {
      submissionByPayment.set(submission.paymentId, submission);
    }
  }

  const rows: ReportRow[] = input.payments.map((payment) => {
    const submission = submissionByPayment.get(payment.id);
    const values: Array<string | number | null> = [];

    for (const column of transactionColumns) {
      switch (column.id) {
        case "reference":
          values.push(payment.reference);
          break;
        case "status":
          values.push(PAYMENT_STATUS_LABELS[payment.status]);
          break;
        case "amount":
          values.push(majorAmount(payment.amountMinor, payment.currency));
          break;
        case "currency":
          values.push(payment.currency);
          break;
        case "refundedAmount":
          values.push(majorAmount(payment.refundedMinor, payment.currency));
          break;
        case "netAmount":
          values.push(
            majorAmount(
              Math.max(payment.amountMinor - payment.refundedMinor, 0),
              payment.currency,
            ),
          );
          break;
        case "commission":
          // Kept as its own column: it is never folded into the amount or
          // presented as merchant earnings.
          values.push(majorAmount(payment.commissionMinor, payment.currency));
          break;
        case "createdAt":
          values.push(payment.createdAt);
          break;
        case "verifiedAt":
          values.push(payment.verifiedAt);
          break;
        case "paymentMethod":
          values.push(payment.paymentMethod);
          break;
        default:
          values.push(null);
      }
    }

    for (const column of customerColumns) {
      if (column.id === "customer.name") {
        values.push(submission?.customerName ?? payment.customerName);
      } else if (column.id === "customer.email") {
        values.push(submission?.customerEmail ?? payment.customerEmail);
      } else if (column.id === "customer.phone") {
        values.push(submission?.customerPhone ?? payment.customerPhone);
      } else if (isCustomCustomerFieldId(column.id)) {
        const fieldId = fieldIdFromCustomerField(column.id);
        values.push(
          answerText(submission?.answers[fieldId]) ||
            payment.customFields[fieldId] ||
            null,
        );
      } else {
        values.push(null);
      }
    }

    return {
      paymentId: payment.id,
      currency: payment.currency,
      values,
    };
  });

  return {
    linkTitle: input.link.title,
    linkCode: input.link.code,
    statuses: input.statuses,
    generatedAt: input.generatedAt ?? new Date(),
    columns,
    rows,
  };
}

export function statusLabels(statuses: PaymentStatus[]): string {
  return statuses.map((status) => PAYMENT_STATUS_LABELS[status]).join(", ");
}

export function formatMinorAmount(amountMinor: number, currency: string): string {
  const exponent = currencyMinorUnit(currency);
  const major = amountMinor / 10 ** exponent;
  return `${currency} ${major.toLocaleString("en-NG", {
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  })}`;
}

export function formatReportDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(
    date.getUTCDate(),
  )} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

/**
 * Excel/LibreOffice execute a cell as a formula when its text starts with
 * =, +, -, @, tab or carriage return. Prefix those values with an apostrophe
 * so customer-entered text is always exported as text.
 */
export function safeSpreadsheetText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function paymentFieldLabel(field: PaymentLinkField): string {
  return field.label.trim() || field.id;
}
