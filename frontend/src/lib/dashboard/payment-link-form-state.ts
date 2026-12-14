export type PaymentLinkFormState = {
  status: "idle" | "error";
  message: string;
  fieldErrors: Partial<
    Record<
      "title" | "description" | "amount" | "currency" | "expiresAt" | "customFields" | "collectEmail",
      string
    >
  >;
};

export const initialPaymentLinkFormState: PaymentLinkFormState = {
  status: "idle",
  message: "",
  fieldErrors: {},
};
