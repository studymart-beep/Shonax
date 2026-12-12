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

export const FIELD_TYPE_OPTIONS = (
  Object.keys(FIELD_TYPE_LABELS) as PaymentLinkFieldType[]
).map((type) => ({ value: type, label: FIELD_TYPE_LABELS[type] }));

export const UPLOAD_MIME_OPTIONS: Array<{
  value: CheckoutUploadMimeType;
  label: string;
  accept: string;
}> = [{ value: "application/pdf", label: "PDF documents", accept: ".pdf" }];

export function isOptionField(type: PaymentLinkFieldType): boolean {
  return type === "select" || type === "radio" || type === "checkbox";
}

export function isFileField(type: PaymentLinkFieldType): boolean {
  return type === "file";
}

export function isTextLikeField(type: PaymentLinkFieldType): boolean {
  return (
    type === "text" ||
    type === "textarea" ||
    type === "email" ||
    type === "tel" ||
    type === "number" ||
    type === "date"
  );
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
