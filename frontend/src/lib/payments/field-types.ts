import type {
  CheckoutUploadMimeType,
  PaymentLinkField,
  PaymentLinkFieldType,
} from "@shonax/backend/contracts";

export const FIELD_TYPE_LABELS: Record<PaymentLinkFieldType, string> = {
  text: "Short text",
  textarea: "Long text / paragraph",
  email: "Email",
  tel: "Phone number",
  number: "Number",
  date: "Date",
  select: "Dropdown",
  radio: "Multiple choice",
  checkbox: "Checkboxes",
  file: "File upload (PDF)",
};

/**
 * The merchant builder only creates these two field types. Legacy links may
 * still contain other types, which stay readable at checkout.
 */
export const CUSTOM_FIELD_TYPE_OPTIONS: Array<{
  value: "text" | "number";
  label: string;
}> = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
];

/**
 * Number answers accept digits and common formatting characters (phone
 * numbers, dates, account numbers) and must contain at least one digit.
 */
export const FORMATTED_NUMBER_PATTERN = /^[0-9+\-()/\s]+$/;

export function isValidFormattedNumber(value: string): boolean {
  const trimmed = value.trim();
  return FORMATTED_NUMBER_PATTERN.test(trimmed) && /\d/.test(trimmed);
}

export const UPLOAD_MIME_OPTIONS: Array<{
  value: CheckoutUploadMimeType;
  label: string;
  accept: string;
}> = [{ value: "application/pdf", label: "PDF documents", accept: ".pdf" }];

export function isFileField(type: PaymentLinkFieldType): boolean {
  return type === "file";
}

export function acceptForField(field: Pick<PaymentLinkField, "allowedFileTypes" | "type">): string {
  const allowed = field.allowedFileTypes ?? [];
  const accepts = UPLOAD_MIME_OPTIONS.filter((option) =>
    allowed.length === 0 ? true : allowed.includes(option.value),
  ).map((option) => option.accept);
  return accepts.join(",");
}

export function guessMimeTypeFromName(name: string): string {
  const extension = name.split(".").pop()?.toLowerCase();
  if (extension === "pdf") return "application/pdf";
  return "";
}

export function createFieldId(isTaken: (id: string) => boolean): string {
  const suffix =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 8)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  let candidate = `field_${suffix}`;
  let counter = 0;
  while (isTaken(candidate)) {
    counter += 1;
    candidate = `field_${suffix}_${counter}`;
  }
  return candidate;
}
