"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import {
  CHECKOUT_UPLOAD_MIME_TYPES,
  PAYMENT_LINK_FIELD_TYPES,
  type CheckoutUploadMimeType,
  type PaymentLinkField,
  type PaymentLinkFieldType,
} from "@shonax/backend/contracts";
import { ROUTES, paymentLinkDetailRoute } from "@/lib/routes";
import { CACHE_TAGS, paymentLinkTag } from "@/lib/cache-tags";
import { majorToMinor } from "@/lib/dashboard/format";
import type { PaymentLinkFormState } from "@/lib/dashboard/payment-link-form-state";
import {
  createPaymentLink,
  deletePaymentLink,
  disablePaymentLink,
  reopenPaymentLink,
  updatePaymentLink,
} from "@/lib/api/resources";
import {
  dateInputToExpiryIso,
  resolveExpiryIso,
} from "@/lib/payments/links";
import { getAccountSettingsCached } from "@/lib/dashboard/preferences";
import { requireVerifiedUser } from "@/lib/supabase/auth";

/**
 * Expiry dates are calendar dates in the merchant's saved time zone. A missing
 * or unreadable setting falls back to UTC, the same default as the backend.
 */
async function merchantTimeZone(): Promise<string> {
  const settings = await getAccountSettingsCached();
  return settings.ok ? settings.data.timezone : "UTC";
}

/** Expire cached payment-link reads after a successful mutation. */
function expireLinkCaches(id?: string) {
  updateTag(CACHE_TAGS.paymentLinks);
  if (id) updateTag(paymentLinkTag(id));
}

function value(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function checked(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

const FIELD_TYPES = new Set<string>(PAYMENT_LINK_FIELD_TYPES);
const UPLOAD_MIMES = new Set<string>(CHECKOUT_UPLOAD_MIME_TYPES);
const OPTION_TYPES = new Set<string>(["select", "radio", "checkbox"]);
const FILE_TYPES = new Set<string>(["file"]);

function stringList(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const cleaned = item.trim().slice(0, maxLength);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= maxItems) break;
  }
  return result;
}

function optionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function parseCustomFields(raw: string): PaymentLinkField[] | string {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return "Custom fields could not be read. Remove and re-add them.";
  }
  if (!Array.isArray(parsed)) return "Custom fields must be a list.";
  if (parsed.length > 40) return "Use at most 40 custom fields.";

  const fields: PaymentLinkField[] = [];
  const seenIds = new Set<string>();

  for (const item of parsed) {
    if (!item || typeof item !== "object") return "A custom field is invalid.";
    const record = item as Record<string, unknown>;
    const label = typeof record.label === "string" ? record.label.trim() : "";
    const type = typeof record.type === "string" ? record.type : "";
    if (!label || label.length > 120) {
      return "Every custom field needs a label of 120 characters or fewer.";
    }
    if (!FIELD_TYPES.has(type)) {
      return "A custom field has an unsupported type.";
    }

    const id =
      typeof record.id === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(record.id.trim())
        ? record.id.trim()
        : `field_${fields.length + 1}`;
    if (seenIds.has(id)) return "Custom field identifiers must be unique.";
    seenIds.add(id);

    const field: PaymentLinkField = {
      id,
      label,
      type: type as PaymentLinkFieldType,
      required: record.required === true,
    };

    const description =
      typeof record.description === "string" ? record.description.trim() : "";
    if (description) field.description = description.slice(0, 400);

    const placeholder =
      typeof record.placeholder === "string" ? record.placeholder.trim() : "";
    if (placeholder) field.placeholder = placeholder.slice(0, 120);

    if (OPTION_TYPES.has(type)) {
      const options = stringList(record.options, 50, 100);
      if (options.length === 0) {
        return `"${label}" needs at least one option.`;
      }
      field.options = options;
    }

    if (FILE_TYPES.has(type)) {
      const allowed = stringList(record.allowedFileTypes, 4, 60).filter((mime) =>
        UPLOAD_MIMES.has(mime),
      ) as CheckoutUploadMimeType[];
      if (allowed.length > 0) field.allowedFileTypes = allowed;
      const maxMb = optionalNumber(record.maxFileSizeMb);
      if (maxMb !== undefined) {
        if (maxMb < 1 || maxMb > 10) return `"${label}" maximum file size must be between 1 and 10 MB.`;
        field.maxFileSizeMb = Math.round(maxMb);
      }
    }

    const minLength = optionalNumber(record.minLength);
    if (minLength !== undefined) field.minLength = Math.max(0, Math.round(minLength));
    const maxLength = optionalNumber(record.maxLength);
    if (maxLength !== undefined) field.maxLength = Math.min(4_000, Math.max(1, Math.round(maxLength)));
    if (
      field.minLength !== undefined &&
      field.maxLength !== undefined &&
      field.minLength > field.maxLength
    ) {
      return `"${label}" minimum length cannot exceed its maximum length.`;
    }

    const min = optionalNumber(record.min);
    if (min !== undefined) field.min = min;
    const max = optionalNumber(record.max);
    if (max !== undefined) field.max = max;
    if (field.min !== undefined && field.max !== undefined && field.min > field.max) {
      return `"${label}" minimum value cannot exceed its maximum value.`;
    }

    // Strip undefined option/file settings so the payload stays clean.
    if (!OPTION_TYPES.has(type)) delete field.options;
    if (!FILE_TYPES.has(type)) {
      delete field.allowedFileTypes;
      delete field.maxFileSizeMb;
    }

    fields.push(field);
  }
  return fields;
}

async function readLinkFields(
  formData: FormData,
  options: { allowPastExpiry?: boolean } = {},
) {
  const title = value(formData, "title");
  const description = value(formData, "description");
  const currency = value(formData, "currency").toUpperCase();
  const amount = value(formData, "amount");
  const expiresAtRaw = value(formData, "expiresAt");
  // Hidden field from edit forms: keeps an existing expiry timestamp (time
  // included) when the merchant only edits unrelated fields.
  const expiresAtOriginal = value(formData, "expiresAtOriginal") || null;
  const fieldErrors: PaymentLinkFormState["fieldErrors"] = {};

  if (!title) {
    fieldErrors.title = "A title is required.";
  } else if (title.length > 160) {
    fieldErrors.title = "Title must be 160 characters or fewer.";
  }

  if (description.length > 500) {
    fieldErrors.description = "Description must be 500 characters or fewer.";
  }

  if (!/^[A-Z]{3}$/.test(currency)) {
    fieldErrors.currency = "Use a three-letter currency code.";
  }

  const amountMinor = /^[A-Z]{3}$/.test(currency)
    ? majorToMinor(amount, currency)
    : null;

  if (amountMinor === null) {
    fieldErrors.amount = "Enter a valid amount greater than zero.";
  }

  const neverExpires = checked(formData, "neverExpires");
  const expiresAt = neverExpires
    ? null
    : resolveExpiryIso(expiresAtRaw, expiresAtOriginal, await merchantTimeZone());
  if (!neverExpires && expiresAtRaw && !expiresAt) {
    fieldErrors.expiresAt = "Enter a valid expiry date.";
  } else if (
    expiresAt &&
    new Date(expiresAt).getTime() <= Date.now() &&
    !options.allowPastExpiry
  ) {
    fieldErrors.expiresAt = "The expiry must be in the future.";
  }

  const customFields = parseCustomFields(value(formData, "customFields"));
  if (typeof customFields === "string") {
    fieldErrors.customFields = customFields;
  }

  return {
    values: {
      title,
      description: description || null,
      amountMinor: amountMinor ?? 0,
      currency,
      expiresAt,
      customFields: typeof customFields === "string" ? [] : customFields,
      collectName: checked(formData, "collectName"),
      collectEmail: checked(formData, "collectEmail"),
      collectPhone: checked(formData, "collectPhone"),
    },
    fieldErrors,
  };
}

function errorMessage(reason: string, message: string): string {
  return reason === "not_configured"
    ? "Payment links are temporarily unavailable. Please try again later."
    : message;
}

export async function createPaymentLinkAction(
  _previousState: PaymentLinkFormState,
  formData: FormData,
): Promise<PaymentLinkFormState> {
  await requireVerifiedUser();

  const { values, fieldErrors } = await readLinkFields(formData);

  if (values.collectEmail === false) {
    fieldErrors.collectEmail =
      "Email collection is required so the buyer can receive a receipt.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  const result = await createPaymentLink(values);

  if (!result.ok) {
    return {
      status: "error",
      message: errorMessage(result.reason, result.message),
      fieldErrors: {},
    };
  }

  revalidatePath(ROUTES.dashboardPaymentLinks);
  revalidatePath(ROUTES.dashboard);
  revalidatePath(ROUTES.dashboardPayments);
  expireLinkCaches(result.data.id);
  // Land on the new link's details page, which shows the success screen
  // (generated URL with Copy / Share actions) when `created=1` is present.
  redirect(`${paymentLinkDetailRoute(result.data.id)}?created=1`);
}

export async function updatePaymentLinkAction(
  _previousState: PaymentLinkFormState,
  formData: FormData,
): Promise<PaymentLinkFormState> {
  await requireVerifiedUser();

  const id = value(formData, "id");
  if (!id) {
    return {
      status: "error",
      message: "The payment link could not be identified.",
      fieldErrors: {},
    };
  }

  const wantsActive = checked(formData, "active");
  // The backend allows keeping a past expiry while the link stays disabled,
  // so editing an expired link must not require changing its expiry first.
  const { values, fieldErrors } = await readLinkFields(formData, {
    allowPastExpiry: !wantsActive,
  });

  if (values.collectEmail === false) {
    fieldErrors.collectEmail =
      "Email collection is required so the buyer can receive a receipt.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  const result = await updatePaymentLink(id, {
    ...values,
    status: wantsActive ? "active" : "disabled",
    confirmHistoricalImpact: checked(formData, "confirmHistoricalImpact"),
  });

  if (!result.ok) {
    return {
      status: "error",
      message: errorMessage(result.reason, result.message),
      fieldErrors: {},
    };
  }

  revalidatePath(ROUTES.dashboardPaymentLinks);
  revalidatePath(paymentLinkDetailRoute(id));
  expireLinkCaches(id);
  redirect(paymentLinkDetailRoute(id));
}

export async function disablePaymentLinkAction(formData: FormData): Promise<void> {
  await requireVerifiedUser();
  const id = String(formData.get("id") ?? "").trim();
  const returnTo = String(formData.get("returnTo") ?? "").trim();

  if (!id) {
    redirect(`${ROUTES.dashboardPaymentLinks}?error=missing-link`);
  }

  const result = await disablePaymentLink(id);

  if (!result.ok) {
    redirect(`${ROUTES.dashboardPaymentLinks}?error=update`);
  }

  revalidatePath(ROUTES.dashboardPaymentLinks);
  revalidatePath(paymentLinkDetailRoute(id));
  expireLinkCaches(id);
  const safeReturnTo =
    returnTo.startsWith("/dashboard/payment-links") && !returnTo.startsWith("//")
      ? returnTo
      : ROUTES.dashboardPaymentLinks;
  redirect(safeReturnTo);
}

export async function reopenPaymentLinkAction(formData: FormData): Promise<void> {
  await requireVerifiedUser();
  const id = String(formData.get("id") ?? "").trim();
  const returnTo = String(formData.get("returnTo") ?? "").trim();
  const neverExpires = checked(formData, "neverExpires");
  const expiresAtRaw = String(formData.get("expiresAt") ?? "").trim();
  const expiresAt = neverExpires
    ? null
    : dateInputToExpiryIso(expiresAtRaw, await merchantTimeZone());

  if (!id) {
    redirect(`${ROUTES.dashboardPaymentLinks}?error=missing-link`);
  }

  if (!neverExpires && expiresAtRaw && !expiresAt) {
    redirect(`${paymentLinkDetailRoute(id)}?error=expiry`);
  }
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
    redirect(`${paymentLinkDetailRoute(id)}?error=expiry`);
  }

  const body: { expiresAt?: string | null } = {};
  if (neverExpires) body.expiresAt = null;
  else if (expiresAt) body.expiresAt = expiresAt;

  const result = await reopenPaymentLink(id, body);
  if (!result.ok) {
    const target = result.code === "conflict" ? `${paymentLinkDetailRoute(id)}?error=expired` : `${ROUTES.dashboardPaymentLinks}?error=reopen`;
    redirect(target);
  }

  revalidatePath(ROUTES.dashboardPaymentLinks);
  revalidatePath(paymentLinkDetailRoute(id));
  expireLinkCaches(id);
  const safeReturnTo =
    returnTo.startsWith("/dashboard/payment-links") && !returnTo.startsWith("//")
      ? returnTo
      : paymentLinkDetailRoute(id);
  redirect(safeReturnTo);
}

export async function deletePaymentLinkAction(formData: FormData): Promise<void> {
  await requireVerifiedUser();
  const id = String(formData.get("id") ?? "").trim();

  if (!id) {
    redirect(`${ROUTES.dashboardPaymentLinks}?error=missing-link`);
  }

  const result = await deletePaymentLink(id);
  if (!result.ok) {
    // A link with payment history is kept for financial record retention.
    const error =
      result.code === "conflict" ? "delete_has_payments" : "delete";
    redirect(`${ROUTES.dashboardPaymentLinks}?error=${error}`);
  }

  revalidatePath(ROUTES.dashboardPaymentLinks);
  revalidatePath(ROUTES.dashboard);
  revalidatePath(ROUTES.dashboardPayments);
  expireLinkCaches(id);
  redirect(`${ROUTES.dashboardPaymentLinks}?deleted=1`);
}
