"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PaymentLinkField } from "@shonax/backend/contracts";
import { ROUTES, paymentLinkDetailRoute } from "@/lib/routes";
import { majorToMinor } from "@/lib/dashboard/format";
import type { PaymentLinkFormState } from "@/lib/dashboard/payment-link-form-state";
import {
  createPaymentLink,
  disablePaymentLink,
  updatePaymentLink,
} from "@/lib/api/resources";
import { dateTimeLocalToIso } from "@/lib/payments/links";
import { requireVerifiedUser } from "@/lib/supabase/auth";

function value(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function checked(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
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
  if (parsed.length > 10) return "Use at most 10 custom fields.";

  const fields: PaymentLinkField[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") return "A custom field is invalid.";
    const record = item as Record<string, unknown>;
    const label = typeof record.label === "string" ? record.label.trim() : "";
    const type = record.type;
    if (!label || label.length > 80) {
      return "Every custom field needs a label of 80 characters or fewer.";
    }
    if (type !== "text" && type !== "email" && type !== "tel") {
      return "Custom field types must be text, email or tel.";
    }
    fields.push({
      id:
        typeof record.id === "string" && record.id
          ? record.id.slice(0, 40)
          : `field-${fields.length + 1}`,
      label,
      type,
      required: record.required === true,
    });
  }
  return fields;
}

function readLinkFields(formData: FormData) {
  const title = value(formData, "title");
  const description = value(formData, "description");
  const imageUrl = value(formData, "imageUrl");
  const currency = value(formData, "currency").toUpperCase();
  const amount = value(formData, "amount");
  const expiresAtRaw = value(formData, "expiresAt");
  const fieldErrors: PaymentLinkFormState["fieldErrors"] = {};

  if (!title) {
    fieldErrors.title = "A title is required.";
  } else if (title.length > 160) {
    fieldErrors.title = "Title must be 160 characters or fewer.";
  }

  if (description.length > 500) {
    fieldErrors.description = "Description must be 500 characters or fewer.";
  }

  if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
    fieldErrors.imageUrl = "Image URL must start with http:// or https://.";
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

  const expiresAt = dateTimeLocalToIso(expiresAtRaw);
  if (expiresAtRaw && !expiresAt) {
    fieldErrors.expiresAt = "Enter a valid expiry date and time.";
  } else if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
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
      imageUrl: imageUrl || null,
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
    ? "The payment API is not connected on this deployment yet."
    : message;
}

export async function createPaymentLinkAction(
  _previousState: PaymentLinkFormState,
  formData: FormData,
): Promise<PaymentLinkFormState> {
  await requireVerifiedUser();

  const { values, fieldErrors } = readLinkFields(formData);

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
  redirect(paymentLinkDetailRoute(result.data.id));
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

  const { values, fieldErrors } = readLinkFields(formData);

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
    status: checked(formData, "active") ? "active" : "disabled",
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
  redirect(returnTo || ROUTES.dashboardPaymentLinks);
}
