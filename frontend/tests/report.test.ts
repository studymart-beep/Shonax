import test from "node:test";
import assert from "node:assert/strict";
import type { PaymentLink } from "@shonax/backend/contracts";
import {
  customerFieldOptions,
  isMonetaryColumn,
} from "../src/lib/payments/report";

const link: PaymentLink = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  code: "lnk_test",
  title: "Registration",
  description: null,
  amountMinor: 10000,
  currency: "NGN",
  status: "active",
  customFields: [
    { id: "reg", label: "Registration Number", type: "text", required: true },
    { id: "legacy", label: "Old Choice", type: "select", required: false, options: ["A"] },
  ],
  collectName: true,
  collectEmail: true,
  collectPhone: false,
  expiresAt: null,
  formVersion: 1,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

test("report customer fields come from what the link actually collects", () => {
  assert.deepEqual(
    customerFieldOptions(link).map((field) => [field.id, field.label]),
    [
      ["customer.name", "Full Name"],
      ["customer.email", "Email Address"],
      ["custom.reg", "Registration Number"],
      ["custom.legacy", "Old Choice"],
    ],
  );

  assert.deepEqual(
    customerFieldOptions({ ...link, collectName: false, collectEmail: false }).map(
      (field) => field.id,
    ),
    ["custom.reg", "custom.legacy"],
  );
});

test("monetary transaction columns are identified for the currency guard", () => {
  assert.equal(isMonetaryColumn("amount"), true);
  assert.equal(isMonetaryColumn("refundedAmount"), true);
  assert.equal(isMonetaryColumn("netAmount"), true);
  assert.equal(isMonetaryColumn("reference"), false);
  assert.equal(isMonetaryColumn("currency"), false);
});
