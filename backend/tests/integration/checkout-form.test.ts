import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createTestContext } from "../helpers.js";
import { validateCustomFieldResponses } from "../../src/server/payments/payment-service.js";
import {
  detectMimeType,
  validateUploadContent,
} from "../../src/server/uploads/file-validation.js";
import { ApiError } from "../../src/server/errors.js";
import type { PaymentLinkField } from "../../src/contracts/index.js";

const ownerHeaders = { Authorization: "Bearer customer-token" };
const otherHeaders = { Authorization: "Bearer other-customer-token" };
const LINK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function pdfBytes(size = 1024): Buffer {
  const buffer = Buffer.alloc(size);
  buffer.write("%PDF-1.7", 0, "ascii");
  return buffer;
}

const ALL_TYPES: PaymentLinkField[] = [
  { id: "full_name", label: "Full name", type: "text", required: true },
  { id: "bio", label: "Additional instructions", type: "textarea", required: false },
  { id: "email", label: "Email address", type: "email", required: true },
  { id: "phone", label: "Phone number", type: "tel", required: false },
  { id: "quantity", label: "Quantity", type: "number", required: true, min: 1, max: 10 },
  { id: "dob", label: "Date of birth", type: "date", required: false },
  {
    id: "programme",
    label: "Programme",
    type: "select",
    required: true,
    options: ["Business", "Science"],
  },
  {
    id: "level",
    label: "Level",
    type: "radio",
    required: true,
    options: ["Beginner", "Advanced"],
  },
  {
    id: "extras",
    label: "Extras",
    type: "checkbox",
    required: false,
    options: ["Sticker", "Guide"],
  },
  { id: "document", label: "Registration document", type: "file", required: true },
];

test("every supported field type validates with good answers", () => {
  const { answers, fileUploadIds } = validateCustomFieldResponses(
    ALL_TYPES,
    {
      full_name: "Ada Lovelace",
      bio: "Please handle with care.",
      email: "ada@example.com",
      phone: "+234 800 000 0000",
      quantity: "2",
      dob: "1990-01-01",
      programme: "Science",
      level: "Beginner",
      extras: ["Sticker", "Guide"],
    },
    { document: "11111111-1111-4111-8111-111111111111" },
  );

  assert.equal(answers.full_name, "Ada Lovelace");
  assert.equal(answers.quantity, "2");
  assert.deepEqual(answers.extras, ["Sticker", "Guide"]);
  assert.deepEqual(fileUploadIds, ["11111111-1111-4111-8111-111111111111"]);
});

test("required fields, unknown ids and invalid values are rejected", () => {
  const expectBad = (fn: () => unknown, pattern: RegExp) => {
    assert.throws(fn, (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.match((error as Error).message, pattern);
      return true;
    });
  };

  expectBad(
    () => validateCustomFieldResponses(ALL_TYPES, { email: "a@b.co", quantity: "1", programme: "Business", level: "Beginner" }, { document: "11111111-1111-4111-8111-111111111111" }),
    /Full name.*required/,
  );
  expectBad(
    () =>
      validateCustomFieldResponses(ALL_TYPES, {
        full_name: "Ada",
        email: "ada@example.com",
        quantity: "1",
        programme: "Business",
        level: "Beginner",
        unknown_field: "x",
      }),
    /do not belong/,
  );
  expectBad(
    () =>
      validateCustomFieldResponses(ALL_TYPES, {
        full_name: "Ada",
        email: "not-an-email",
        quantity: "1",
        programme: "Business",
        level: "Beginner",
      }),
    /valid email/,
  );
  expectBad(
    () =>
      validateCustomFieldResponses(ALL_TYPES, {
        full_name: "Ada",
        email: "ada@example.com",
        quantity: "99",
        programme: "Business",
        level: "Beginner",
      }),
    /at most 10/,
  );
  expectBad(
    () =>
      validateCustomFieldResponses(ALL_TYPES, {
        full_name: "Ada",
        email: "ada@example.com",
        quantity: "1",
        programme: "Astronomy",
        level: "Beginner",
      }),
    /not a valid option/,
  );
  expectBad(
    () =>
      validateCustomFieldResponses(ALL_TYPES, {
        full_name: "Ada",
        email: "ada@example.com",
        quantity: "1",
        programme: "Business",
        level: "Beginner",
        extras: ["Jetpack"],
      }),
    /not a valid option/,
  );
  expectBad(
    () =>
      validateCustomFieldResponses(ALL_TYPES, {
        full_name: "Ada",
        email: "ada@example.com",
        quantity: "1",
        programme: "Business",
        level: "Beginner",
        dob: "01/01/1990",
      }),
    /valid date/,
  );
  // Inline values for file fields are never accepted.
  expectBad(
    () =>
      validateCustomFieldResponses(ALL_TYPES, {
        full_name: "Ada",
        email: "ada@example.com",
        quantity: "1",
        programme: "Business",
        level: "Beginner",
        document: "fake.pdf",
      }),
    /secure upload/,
  );
});

test("file content detection uses actual bytes, not names", () => {
  assert.equal(detectMimeType(pdfBytes()), "application/pdf");
  assert.equal(detectMimeType(Buffer.from("plain text disguised as document.pdf")), null);

  const ok = validateUploadContent({
    buffer: pdfBytes(),
    allowedMimeTypes: ["application/pdf"],
    maxBytes: 2048,
  });
  assert.deepEqual(ok, { ok: true, contentType: "application/pdf", sizeBytes: 1024 });

  const tooBig = validateUploadContent({
    buffer: pdfBytes(4096),
    allowedMimeTypes: ["application/pdf"],
    maxBytes: 1024,
  });
  assert.equal(tooBig.ok, false);

  const wrongType = validateUploadContent({
    buffer: pdfBytes(),
    allowedMimeTypes: [],
    maxBytes: 2048,
  });
  assert.equal(wrongType.ok, false);
});

test("form creation accepts all field types and rejects bad definitions", async () => {
  const { app } = createTestContext();

  const created = await request(app)
    .post("/api/v1/payment-links")
    .set(ownerHeaders)
    .send({
      title: "Registration",
      amountMinor: 10000,
      currency: "USD",
      customFields: ALL_TYPES,
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.customFields.length, ALL_TYPES.length);

  const badOption = await request(app)
    .post("/api/v1/payment-links")
    .set(ownerHeaders)
    .send({
      title: "Bad",
      amountMinor: 10000,
      currency: "USD",
      customFields: [{ id: "choice", label: "Choice", type: "select", required: true }],
    });
  assert.equal(badOption.status, 400);

  const badAllowedType = await request(app)
    .post("/api/v1/payment-links")
    .set(ownerHeaders)
    .send({
      title: "Bad upload type",
      amountMinor: 10000,
      currency: "USD",
      customFields: [
        {
          id: "document",
          label: "Document",
          type: "file",
          required: true,
          allowedFileTypes: ["text/plain"],
        },
      ],
    });
  assert.equal(badAllowedType.status, 400);

  const duplicateIds = await request(app)
    .post("/api/v1/payment-links")
    .set(ownerHeaders)
    .send({
      title: "Dupes",
      amountMinor: 10000,
      currency: "USD",
      customFields: [
        { id: "same", label: "One", type: "text", required: false },
        { id: "same", label: "Two", type: "text", required: false },
      ],
    });
  assert.equal(duplicateIds.status, 400);
});

test("disable keeps checkout closed and reopen restores it only when unexpired", async () => {
  // Reopen a disabled, unexpired link.
  const active = createTestContext({ link: { status: "disabled" } });
  const reopened = await request(active.app)
    .post(`/api/v1/payment-links/${LINK_ID}/reopen`)
    .set(ownerHeaders)
    .send({});
  assert.equal(reopened.status, 200);
  assert.equal(reopened.body.data.status, "active");

  // Expired links cannot reopen without a new expiry.
  const expired = createTestContext({
    link: {
      status: "disabled",
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    },
  });
  const blocked = await request(expired.app)
    .post(`/api/v1/payment-links/${LINK_ID}/reopen`)
    .set(ownerHeaders)
    .send({});
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.error.message, /expired/i);

  const withNewExpiry = await request(expired.app)
    .post(`/api/v1/payment-links/${LINK_ID}/reopen`)
    .set(ownerHeaders)
    .send({ expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
  assert.equal(withNewExpiry.status, 200);

  const neverExpires = await request(expired.app)
    .post(`/api/v1/payment-links/${LINK_ID}/reopen`)
    .set(ownerHeaders)
    .send({ expiresAt: null });
  assert.equal(neverExpires.status, 200);

  // Ownership: another merchant cannot reopen someone else's link.
  const foreign = await request(active.app)
    .post(`/api/v1/payment-links/${LINK_ID}/reopen`)
    .set(otherHeaders)
    .send({});
  assert.equal(foreign.status, 404);
});

test("secure upload flow: authorize, store bytes, verify by content, checkout", async () => {
  const context = createTestContext({
    link: {
      customFields: [
        { id: "document", label: "Registration document", type: "file", required: true },
      ],
    },
  });
  const quoteId = [...context.quotes.keys()][0]!;

  // Oversize authorization is rejected before any upload URL is issued.
  const oversize = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/uploads")
    .send({
      fieldId: "document",
      fileName: "big.pdf",
      contentType: "application/pdf",
      sizeBytes: 11 * 1024 * 1024,
    });
  assert.equal(oversize.status, 413);
  assert.equal(oversize.body.error.code, "file_too_large");

  // Only PDF documents are accepted for uploads.
  const unsupportedType = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/uploads")
    .send({
      fieldId: "document",
      fileName: "notes.txt",
      contentType: "text/plain",
      sizeBytes: 2048,
    });
  assert.equal(unsupportedType.status, 400);

  const authorized = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/uploads")
    .send({
      fieldId: "document",
      fileName: "registration.pdf",
      contentType: "application/pdf",
      sizeBytes: 1024,
    });
  assert.equal(authorized.status, 201);
  const uploadId = authorized.body.data.uploadId as string;
  assert.ok(authorized.body.data.uploadUrl.includes("token=test-token"));
  assert.ok(!authorized.body.data.path.includes(".."));

  context.storageBuffers.set(authorized.body.data.path, pdfBytes());

  const completed = await request(context.app)
    .post(`/api/v1/public/payment-links/lnk_test/uploads/${uploadId}/complete`)
    .send({});
  assert.equal(completed.status, 200);
  assert.equal(completed.body.data.status, "verified");

  // Checkout without the required upload is rejected.
  const missingFile = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-file-missing")
    .send({
      name: "Guest",
      email: "guest@example.com",
      currency: "USD",
      fxQuoteId: quoteId,
    });
  assert.equal(missingFile.status, 400);
  assert.match(missingFile.body.error.message, /Registration document/);

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-file-ok")
    .send({
      name: "Guest",
      email: "guest@example.com",
      currency: "USD",
      fxQuoteId: quoteId,
      uploads: { document: uploadId },
    });
  assert.equal(checkout.status, 201);
  assert.ok(checkout.body.data.submissionId);

  const submissionCall = context.calls.createCheckoutSubmission?.[0]?.[0] as {
    fieldSnapshot: PaymentLinkField[];
    answers: Record<string, string>;
  };
  assert.equal(submissionCall.fieldSnapshot[0]?.label, "Registration document");
  assert.equal(submissionCall.answers.document, uploadId);

  // The owning merchant can list the submission (pending payment shown as-is).
  const submissions = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}/submissions`)
    .set(ownerHeaders);
  assert.equal(submissions.status, 200);
  assert.equal(submissions.body.data.length, 1);
  assert.equal(submissions.body.data[0].paymentStatus, "pending");
  assert.equal(submissions.body.data[0].files[0].originalName, "registration.pdf");

  // Only the owning merchant can get a signed download.
  const ownerDownload = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}/files/${uploadId}/download`)
    .set(ownerHeaders);
  assert.equal(ownerDownload.status, 200);
  assert.ok(ownerDownload.body.data.url.includes("sig=test"));

  const foreignDownload = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}/files/${uploadId}/download`)
    .set(otherHeaders);
  assert.equal(foreignDownload.status, 404);
});

test("fake PDF bytes are rejected and the upload is removed", async () => {
  const context = createTestContext({
    link: {
      customFields: [
        { id: "document", label: "Registration document", type: "file", required: true },
      ],
    },
  });

  const authorized = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/uploads")
    .send({
      fieldId: "document",
      fileName: "registration.pdf",
      contentType: "application/pdf",
      sizeBytes: 32,
    });
  assert.equal(authorized.status, 201);
  context.storageBuffers.set(
    authorized.body.data.path,
    Buffer.from("this is not a pdf at all"),
  );

  const completed = await request(context.app)
    .post(
      `/api/v1/public/payment-links/lnk_test/uploads/${authorized.body.data.uploadId}/complete`,
    )
    .send({});
  assert.equal(completed.status, 400);
  assert.equal(completed.body.error.code, "invalid_file_content");
  assert.equal(context.storageBuffers.has(authorized.body.data.path), false);
});

test("uploads cannot be authorized for unknown fields or other links", async () => {
  const context = createTestContext({
    link: {
      customFields: [
        { id: "reg_no", label: "Registration number", type: "text", required: true },
      ],
    },
  });

  const textFieldUpload = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/uploads")
    .send({
      fieldId: "reg_no",
      fileName: "x.pdf",
      contentType: "application/pdf",
      sizeBytes: 1024,
    });
  assert.equal(textFieldUpload.status, 400);

  const unknownField = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/uploads")
    .send({
      fieldId: "someone_elses_field",
      fileName: "x.pdf",
      contentType: "application/pdf",
      sizeBytes: 1024,
    });
  assert.equal(unknownField.status, 400);
});

test("historical submissions keep their snapshot after the form is edited", async () => {
  const context = createTestContext({
    link: {
      customFields: [
        { id: "school", label: "School name", type: "text", required: true },
      ],
    },
  });
  const quoteId = [...context.quotes.keys()][0]!;

  const checkout = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-history-1")
    .send({
      name: "Guest",
      email: "guest@example.com",
      currency: "USD",
      fxQuoteId: quoteId,
      customFields: { school: "Old School" },
    });
  assert.equal(checkout.status, 201);

  const edited = await request(context.app)
    .patch(`/api/v1/payment-links/${LINK_ID}`)
    .set(ownerHeaders)
    .send({
      customFields: [
        { id: "school", label: "Institution name", type: "text", required: true },
      ],
    });
  assert.equal(edited.status, 200);

  const submissions = await request(context.app)
    .get(`/api/v1/payment-links/${LINK_ID}/submissions`)
    .set(ownerHeaders);
  assert.equal(submissions.status, 200);
  assert.equal(submissions.body.data[0].answers[0].label, "School name");
  assert.equal(submissions.body.data[0].answers[0].value, "Old School");
  assert.equal(submissions.body.data[0].paymentStatus, "pending");
});

test("number fields keep common formatting and required text/number fields are enforced", () => {
  const fields: PaymentLinkField[] = [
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
    const { answers } = validateCustomFieldResponses(fields, {
      phone: value,
      note: "ok",
    });
    assert.equal(answers.phone, value, `number answer is kept verbatim: ${value}`);
  }

  const expectBad = (responses: Record<string, string>, pattern: RegExp) => {
    assert.throws(
      () => validateCustomFieldResponses(fields, responses),
      (error: unknown) => {
        assert.ok(error instanceof ApiError);
        assert.match((error as Error).message, pattern);
        return true;
      },
    );
  };

  expectBad({ note: "ok" }, /Phone number.*required/);
  expectBad({ phone: "0801" }, /Note.*required/);
  expectBad({ phone: "not-a-number", note: "ok" }, /must be a number/);
  expectBad({ phone: "///", note: "ok" }, /must be a number/);

  // Historical optional fields keep working as optional.
  const legacyOptional: PaymentLinkField[] = [
    { id: "legacy", label: "Legacy note", type: "text", required: false },
  ];
  assert.deepEqual(validateCustomFieldResponses(legacyOptional, {}), {
    answers: {},
    fileUploadIds: [],
  });
});

test("formatted number answers are stored with the submission and payment", async () => {
  const context = createTestContext({
    link: {
      customFields: [
        { id: "phone", label: "Phone number", type: "number", required: true },
        { id: "notes", label: "Notes", type: "text", required: true },
      ],
    },
  });
  const quoteId = [...context.quotes.keys()][0]!;
  const body = {
    name: "Guest",
    email: "guest@example.com",
    currency: "USD",
    fxQuoteId: quoteId,
  };

  const blocked = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-number-missing")
    .send(body);
  assert.equal(blocked.status, 400);
  assert.match(blocked.body.error.message, /Phone number.*required/);

  const accepted = await request(context.app)
    .post("/api/v1/public/payment-links/lnk_test/checkout")
    .set("Idempotency-Key", "checkout-number-formatted")
    .send({
      ...body,
      customFields: { phone: "+234 801 234 5678", notes: "Leave at gate" },
    });
  assert.equal(accepted.status, 201);

  const submission = context.calls.createCheckoutSubmission?.[0]?.[0] as {
    fieldSnapshot: PaymentLinkField[];
    answers: Record<string, string>;
  };
  assert.deepEqual(
    submission.fieldSnapshot.map((field) => [field.id, field.label, field.type]),
    [
      ["phone", "Phone number", "number"],
      ["notes", "Notes", "text"],
    ],
  );
  assert.equal(submission.answers.phone, "+234 801 234 5678");
  assert.equal(submission.answers.notes, "Leave at gate");

  const payment = context.calls.createPayment?.[0]?.[0] as {
    customFieldResponses: Record<string, string>;
  };
  assert.equal(payment.customFieldResponses.phone, "+234 801 234 5678");
});
