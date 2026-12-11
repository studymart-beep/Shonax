"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/routes";
import { majorToMinor } from "@/lib/dashboard/format";
import type { PaymentLinkFormState } from "@/lib/dashboard/payment-link-form-state";
import { createPaymentLink, disablePaymentLink } from "@/lib/api/resources";
import { requireVerifiedUser } from "@/lib/supabase/auth";

function value(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function createPaymentLinkAction(
  _previousState: PaymentLinkFormState,
  formData: FormData,
): Promise<PaymentLinkFormState> {
  await requireVerifiedUser();

  const title = value(formData, "title");
  const description = value(formData, "description");
  const currency = value(formData, "currency").toUpperCase();
  const amount = value(formData, "amount");
  const fieldErrors: PaymentLinkFormState["fieldErrors"] = {};

  if (!title) {
    fieldErrors.title = "A title is required.";
  } else if (title.length > 160) {
    fieldErrors.title = "Title must be 160 characters or fewer.";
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

  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  const result = await createPaymentLink({
    title,
    description: description || null,
    amountMinor: amountMinor!,
    currency,
  });

  if (!result.ok) {
    return {
      status: "error",
      message:
        result.reason === "not_configured"
          ? "The payment API is not connected on this deployment yet."
          : result.message,
      fieldErrors: {},
    };
  }

  revalidatePath(ROUTES.dashboardPaymentLinks);
  redirect(ROUTES.dashboardPaymentLinks);
}

export async function disablePaymentLinkAction(formData: FormData): Promise<void> {
  await requireVerifiedUser();
  const id = String(formData.get("id") ?? "").trim();

  if (!id) {
    redirect(`${ROUTES.dashboardPaymentLinks}?error=missing-link`);
  }

  const result = await disablePaymentLink(id);

  if (!result.ok) {
    redirect(`${ROUTES.dashboardPaymentLinks}?error=update`);
  }

  revalidatePath(ROUTES.dashboardPaymentLinks);
  redirect(ROUTES.dashboardPaymentLinks);
}
