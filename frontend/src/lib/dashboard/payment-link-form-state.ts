export type PaymentLinkFormState = {
  status: "idle" | "error";
  message: string;
  fieldErrors: Partial<Record<"title" | "amount" | "currency", string>>;
};

export const initialPaymentLinkFormState: PaymentLinkFormState = {
  status: "idle",
  message: "",
  fieldErrors: {},
};
