import test from "node:test";
import assert from "node:assert/strict";
import type { PaymentLinkField } from "@shonax/backend/contracts";
import {
  createSubmissionGate,
  isPlausiblePhoneNumber,
  validateCheckoutFields,
} from "../src/lib/payments/checkout-form";

const base = {
  collectName: true,
  collectPhone: true,
  values: { name: "Ada Lovelace", email: "ada@example.com", phone: "+234 800 000 0000" },
};

test("the submission gate blocks a rapid duplicate and reopens after leaving", () => {
  const gate = createSubmissionGate();
  assert.equal(gate.tryEnter(), true);
  // A second click before React disables the button must be ignored.
  assert.equal(gate.tryEnter(), false);
  assert.equal(gate.tryEnter(), false);
  assert.equal(gate.isLocked(), true);
  gate.leave();
  assert.equal(gate.isLocked(), false);
  assert.equal(gate.tryEnter(), true);
});

test("a fully filled checkout passes validation", () => {
  assert.deepEqual(validateCheckoutFields(base), {});
});

test("required name, email and phone produce clear messages", () => {
  const errors = validateCheckoutFields({
    ...base,
    values: { name: "  ", email: "", phone: "" },
  });
  assert.equal(errors.name, "Enter your full name.");
  assert.equal(errors.email, "Enter your email address.");
  assert.equal(errors.phone, "Enter your phone number.");
});

test("optional name is not required when the link does not collect it", () => {
  assert.deepEqual(
    validateCheckoutFields({
      ...base,
      collectName: false,
      collectPhone: false,
      values: { name: "", email: "ada@example.com", phone: "" },
    }),
    {},
  );
});

test("malformed email and phone numbers are rejected", () => {
  const badEmail = validateCheckoutFields({
    ...base,
    values: { ...base.values, email: "not-an-email" },
  });
  assert.equal(badEmail.email, "Enter a valid email address.");

  for (const phone of ["12", "abc-def", "+234", "12345678901234567890"]) {
    assert.equal(isPlausiblePhoneNumber(phone), false, phone);
  }
  for (const phone of ["+234 800 000 0000", "(080) 123-4567", "08012345678"]) {
    assert.equal(isPlausiblePhoneNumber(phone), true, phone);
  }

  const badPhone = validateCheckoutFields({
    ...base,
    values: { ...base.values, phone: "nope" },
  });
  assert.equal(
    badPhone.phone,
    "Enter a valid phone number, including the country code.",
  );
});

test("an invalid optional phone is still rejected when provided", () => {
  const errors = validateCheckoutFields({
    ...base,
    collectPhone: false,
    values: { ...base.values, phone: "12" },
  });
  assert.ok(errors.phone);
});

test("required custom fields are enforced by type", () => {
  const fields: PaymentLinkField[] = [
    { id: "order", label: "Order number", type: "text", required: true },
    { id: "notes", label: "Notes", type: "text", required: false },
    { id: "extras", label: "Extras", type: "checkbox", required: true, options: ["A", "B"] },
    { id: "document", label: "Document", type: "file", required: true },
  ];

  const missing = validateCheckoutFields({ ...base, customFields: fields });
  assert.equal(missing.order, '"Order number" is required.');
  assert.equal(missing.extras, 'Select at least one option for "Extras".');
  assert.equal(missing.document, '"Document" requires a file upload.');
  assert.equal(missing.notes, undefined);

  const filled = validateCheckoutFields({
    ...base,
    customFields: fields,
    customValues: { order: "SHX-1", extras: ["A"] },
    fileSelections: { document: { hasFile: true, uploadId: "upload-1" } },
  });
  assert.deepEqual(filled, {});
});

test("custom field formats mirror the backend rules", () => {
  const fields: PaymentLinkField[] = [
    { id: "mail", label: "Contact email", type: "email", required: false },
    { id: "tel", label: "Alt phone", type: "tel", required: false },
    { id: "qty", label: "Quantity", type: "number", required: false, min: 1, max: 5 },
    { id: "date", label: "Date", type: "date", required: false },
    { id: "pick", label: "Pick", type: "select", required: false, options: ["One"] },
  ];

  const errors = validateCheckoutFields({
    ...base,
    customFields: fields,
    customValues: {
      mail: "nope",
      tel: "12",
      qty: "9",
      date: "01/01/2026",
      pick: "Two",
    },
  });
  assert.match(errors.mail!, /valid email/);
  assert.match(errors.tel!, /valid phone/);
  assert.match(errors.qty!, /at most 5/);
  assert.match(errors.date!, /valid date/);
  assert.match(errors.pick!, /not a valid option/);

  assert.deepEqual(
    validateCheckoutFields({
      ...base,
      customFields: fields,
      customValues: {
        mail: "ok@example.com",
        tel: "+234 800 000 0000",
        qty: "3",
        date: "2026-01-01",
        pick: "One",
      },
    }),
    {},
  );
});

test("required text and number custom fields are enforced and number formatting is accepted", () => {
  const customFields: PaymentLinkField[] = [
    { id: "phone", label: "Phone number", type: "number", required: true },
    { id: "note", label: "Note", type: "text", required: true },
  ];

  for (const value of [
    "08012345678",
    "+2348012345678",
    "12/04/2026",
    "123-456-789",
    "(080) 123 4567",
  ]) {
    const errors = validateCheckoutFields({
      ...base,
      customFields,
      customValues: { phone: value, note: "ok" },
    });
    assert.deepEqual(errors, {}, value);
  }

  assert.equal(
    validateCheckoutFields({
      ...base,
      customFields,
      customValues: { note: "ok" },
    }).phone,
    '"Phone number" is required.',
  );
  assert.equal(
    validateCheckoutFields({
      ...base,
      customFields,
      customValues: { phone: "0801" },
    }).note,
    '"Note" is required.',
  );
  assert.equal(
    validateCheckoutFields({
      ...base,
      customFields,
      customValues: { phone: "not-a-number", note: "ok" },
    }).phone,
    '"Phone number" must be a number.',
  );
});
