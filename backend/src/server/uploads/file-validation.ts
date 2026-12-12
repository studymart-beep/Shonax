import { randomUUID } from "node:crypto";
import type { PaymentLinkField } from "../../contracts/index.js";

export const SUPPORTED_UPLOAD_MIME_TYPES = ["application/pdf"] as const;

export type SupportedUploadMimeType = (typeof SUPPORTED_UPLOAD_MIME_TYPES)[number];

const EXTENSIONS: Record<SupportedUploadMimeType, string> = {
  "application/pdf": "pdf",
};

export function isSupportedUploadMimeType(
  value: string,
): value is SupportedUploadMimeType {
  return (SUPPORTED_UPLOAD_MIME_TYPES as readonly string[]).includes(value);
}

/**
 * Detect a supported file type from its actual bytes.
 *
 * Browser MIME types and file extensions are attacker-controlled, so uploads are
 * only accepted when the leading bytes match a supported signature.
 */
export function detectMimeType(buffer: Buffer): SupportedUploadMimeType | null {
  if (buffer.length >= 5 && buffer.toString("ascii", 0, 5) === "%PDF-") {
    return "application/pdf";
  }

  return null;
}

export type UploadValidationResult =
  | { ok: true; contentType: SupportedUploadMimeType; sizeBytes: number }
  | { ok: false; code: string; message: string };

export function validateUploadContent(input: {
  buffer: Buffer;
  allowedMimeTypes: readonly string[];
  maxBytes: number;
}): UploadValidationResult {
  if (input.buffer.length === 0) {
    return { ok: false, code: "empty_file", message: "The uploaded file is empty." };
  }

  if (input.buffer.length > input.maxBytes) {
    return {
      ok: false,
      code: "file_too_large",
      message: `The uploaded file is larger than ${Math.floor(input.maxBytes / (1024 * 1024))} MB.`,
    };
  }

  const detected = detectMimeType(input.buffer);
  if (!detected) {
    return {
      ok: false,
      code: "invalid_file_content",
      message: "The uploaded file is not a supported PDF file.",
    };
  }

  if (!input.allowedMimeTypes.includes(detected)) {
    return {
      ok: false,
      code: "file_type_not_allowed",
      message: "This file type is not accepted for this field.",
    };
  }

  return { ok: true, contentType: detected, sizeBytes: input.buffer.length };
}

/** Remove path separators and control characters from a display file name. */
export function sanitizeOriginalFileName(value: string): string {
  const cleaned = value
    .replace(/[\\/]/g, "_")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "upload";
  return cleaned.slice(0, 180);
}

export function extensionForMimeType(mime: string): string {
  return isSupportedUploadMimeType(mime) ? EXTENSIONS[mime] : "bin";
}

/** Storage paths are fully server-generated, so a client cannot traverse paths. */
export function buildCheckoutStoragePath(input: {
  ownerId: string;
  paymentLinkId: string;
  mime: string;
}): string {
  const safeOwner = input.ownerId.replace(/[^a-zA-Z0-9-]/g, "");
  const safeLink = input.paymentLinkId.replace(/[^a-zA-Z0-9-]/g, "");
  return `checkout/${safeOwner}/${safeLink}/${randomUUID()}.${extensionForMimeType(input.mime)}`;
}

export function allowedTypesForField(
  field: PaymentLinkField,
  deploymentAllowed: readonly string[],
): string[] {
  const fieldAllowed =
    field.allowedFileTypes && field.allowedFileTypes.length > 0
      ? field.allowedFileTypes
      : deploymentAllowed;

  return fieldAllowed.filter((mime) => deploymentAllowed.includes(mime));
}

export function maxBytesForField(
  field: PaymentLinkField,
  deploymentMaxMb: number,
): number {
  const fieldMb =
    typeof field.maxFileSizeMb === "number" ? field.maxFileSizeMb : deploymentMaxMb;
  return Math.min(fieldMb, deploymentMaxMb) * 1024 * 1024;
}
