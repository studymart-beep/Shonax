import type { PaymentLinkField } from "@shonax/backend/contracts";
import { isFileField, isValidFormattedNumber } from "./field-types";

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_PATTERN = /^\+?[0-9\s().-]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PLAIN_NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;

/**
 * Phone numbers are accepted in international formats (spaces, dashes,
 * dots, parentheses, optional leading +) but must contain a plausible
 * number of digits. Mirrors the backend rule so the buyer sees errors
 * before a request is made; the backend stays authoritative.
 */
export function isPlausiblePhoneNumber(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 5 || trimmed.length > 40) return false;
  if (!PHONE_PATTERN.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "").length;
  return digits >= 7 && digits <= 15;
}

/**
 * Synchronous single-flight gate for checkout submission.
 *
 * React state updates are asynchronous, so a fast double click can fire
 * the submit handler twice before the button is re-rendered as disabled.
 * This gate is set before the first await and only released when the
 * attempt has definitively ended, which guarantees at most one payment
 * initialization per attempt.
 */
export function createSubmissionGate() {
  let locked = false;
  return {
    tryEnter(): boolean {
      if (locked) return false;
      locked = true;
      return true;
    },
    leave(): void {
      locked = false;
    },
    isLocked(): boolean {
      return locked;
    },
  };
}

export type CheckoutFileSelection = {
  /** A file is selected locally and/or already uploaded. */
  hasFile: boolean;
  uploadId?: string;
};

export type CheckoutValidationInput = {
  collectName: boolean;
  collectPhone: boolean;
  values: { name: string; email: string; phone: string };
  customFields?: PaymentLinkField[];
  /** Text-like answers keyed by field id; checkbox answers are arrays. */
  customValues?: Record<string, string | string[]>;
  fileSelections?: Record<string, CheckoutFileSelection>;
};

/**
 * Client-side validation mirroring the backend checkout contract.
 *
 * It returns errors keyed by field name/id in display order and never
 * mutates the input. The backend re-validates everything, so this is a
 * UX layer only: it must never be treated as proof a payment is valid.
 */
export function validateCheckoutFields(
  input: CheckoutValidationInput,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.values.name.trim();
  const email = input.values.email.trim();
  const phone = input.values.phone.trim();

  if (input.collectName && !name) {
    errors.name = "Enter your full name.";
  }

  if (!email) {
    errors.email = "Enter your email address.";
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  if (input.collectPhone && !phone) {
    errors.phone = "Enter your phone number.";
  } else if (phone && !isPlausiblePhoneNumber(phone)) {
    errors.phone = "Enter a valid phone number, including the country code.";
  }

  for (const field of input.customFields ?? []) {
    if (isFileField(field.type)) {
      if (field.required && !input.fileSelections?.[field.id]?.hasFile) {
        errors[field.id] = `"${field.label}" requires a file upload.`;
      }
      continue;
    }

    const raw = input.customValues?.[field.id];
    const values = Array.isArray(raw)
      ? raw.map((entry) => entry.trim()).filter(Boolean)
      : typeof raw === "string" && raw.trim()
        ? [raw.trim()]
        : [];

    if (values.length === 0) {
      if (field.required) {
        errors[field.id] =
          field.type === "checkbox"
            ? `Select at least one option for "${field.label}".`
            : `"${field.label}" is required.`;
      }
      continue;
    }

    if (field.type === "checkbox") {
      const allowed = new Set(field.options ?? []);
      if (values.some((value) => !allowed.has(value))) {
        errors[field.id] = `Choose valid options for "${field.label}".`;
      }
      continue;
    }

    const value = values[0]!;

    if (field.maxLength !== undefined && value.length > field.maxLength) {
      errors[field.id] = `"${field.label}" must be ${field.maxLength} characters or fewer.`;
      continue;
    }
    if (field.minLength !== undefined && value.length < field.minLength) {
      errors[field.id] = `"${field.label}" must be at least ${field.minLength} characters.`;
      continue;
    }
    if (field.type === "email" && !EMAIL_PATTERN.test(value)) {
      errors[field.id] = `"${field.label}" must be a valid email address.`;
      continue;
    }
    if (field.type === "tel" && !isPlausiblePhoneNumber(value)) {
      errors[field.id] = `"${field.label}" must be a valid phone number.`;
      continue;
    }
    if (field.type === "number") {
      if (!isValidFormattedNumber(value)) {
        errors[field.id] = `"${field.label}" must be a number.`;
        continue;
      }
      // Formatted answers such as 0801 234 5678 or 12/04/2026 are kept as
      // entered; numeric limits only apply to plain numeric values.
      if (PLAIN_NUMBER_PATTERN.test(value) && (field.min !== undefined || field.max !== undefined)) {
        const parsed = Number(value);
        if (field.min !== undefined && parsed < field.min) {
          errors[field.id] = `"${field.label}" must be at least ${field.min}.`;
          continue;
        }
        if (field.max !== undefined && parsed > field.max) {
          errors[field.id] = `"${field.label}" must be at most ${field.max}.`;
          continue;
        }
      }
    }
    if (
      field.type === "date" &&
      (!DATE_PATTERN.test(value) ||
        Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()))
    ) {
      errors[field.id] = `"${field.label}" must be a valid date.`;
      continue;
    }
    if (
      (field.type === "select" || field.type === "radio") &&
      !(field.options ?? []).includes(value)
    ) {
      errors[field.id] = `"${value}" is not a valid option for "${field.label}".`;
    }
  }

  return errors;
}
