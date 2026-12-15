import type { PaymentLink, PaymentStatus } from "@shonax/backend/contracts";
import {
  PAYMENT_REPORT_STANDARD_FIELDS,
  PAYMENT_REPORT_TRANSACTION_COLUMNS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
} from "@shonax/backend/contracts";

export const CUSTOM_CUSTOMER_FIELD_PREFIX = "custom.";

export type CustomerFieldOption = { id: string; label: string };

export const REPORT_STATUS_OPTIONS: Array<{
  id: PaymentStatus;
  label: string;
}> = PAYMENT_STATUSES.map((status) => ({
  id: status,
  label: PAYMENT_STATUS_LABELS[status],
}));

export const REPORT_TRANSACTION_COLUMNS = PAYMENT_REPORT_TRANSACTION_COLUMNS;

export const DEFAULT_REPORT_STATUSES: PaymentStatus[] = ["successful"];

export const DEFAULT_TRANSACTION_COLUMNS = [
  "reference",
  "status",
  "amount",
  "currency",
  "commission",
  "createdAt",
];

/**
 * Customer fields actually collected by this link, in merchant order.
 * Standard fields only appear when the link collects them; custom fields use
 * their real labels and the shared `custom.<fieldId>` report id.
 */
export function customerFieldOptions(link: PaymentLink): CustomerFieldOption[] {
  const options: CustomerFieldOption[] = [];

  if (link.collectName) {
    const name = PAYMENT_REPORT_STANDARD_FIELDS.find(
      (field) => field.id === "customer.name",
    )!;
    options.push({ id: name.id, label: name.label });
  }
  if (link.collectEmail) {
    const email = PAYMENT_REPORT_STANDARD_FIELDS.find(
      (field) => field.id === "customer.email",
    )!;
    options.push({ id: email.id, label: email.label });
  }
  if (link.collectPhone) {
    const phone = PAYMENT_REPORT_STANDARD_FIELDS.find(
      (field) => field.id === "customer.phone",
    )!;
    options.push({ id: phone.id, label: phone.label });
  }

  for (const field of link.customFields) {
    options.push({
      id: `${CUSTOM_CUSTOMER_FIELD_PREFIX}${field.id}`,
      label: field.label,
    });
  }

  return options;
}

export function isMonetaryColumn(id: string): boolean {
  return (
    id === "amount" ||
    id === "refundedAmount" ||
    id === "netAmount" ||
    id === "commission"
  );
}
