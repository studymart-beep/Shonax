import test from "node:test";
import assert from "node:assert/strict";
import {
  documentKindForStatus,
  renderPaymentDocument,
} from "../../src/server/receipts/payment-document.js";

const base = {
  reference: "shx_test_reference",
  amountMinor: 10000,
  currency: "NGN",
  businessName: "Test Business (Lagos)",
  description: "Payment for (test) link",
  customerName: "Guest Buyer",
  customerEmail: "buyer@example.com",
  paymentMethod: "bank_transfer",
  createdAt: "2026-12-13T10:00:00.000Z",
  verifiedAt: "2026-12-13T10:05:00.000Z",
};

test("successful payment renders a paid receipt PDF with verified details", () => {
  const pdf = renderPaymentDocument({ ...base, status: "successful" });
  const text = pdf.toString("latin1");
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.endsWith("%%EOF\n"));
  assert.match(text, /PAYMENT RECEIPT/);
  assert.match(text, /NGN 100\.00/);
  assert.match(text, /shx_test_reference/);
  assert.match(text, /bank_transfer/);
  // Parentheses in merchant text are escaped, not injected into the stream.
  assert.match(text, /Payment for \(test\) link|Payment for \\\(test\\\) link/);
});

test("failed and cancelled statuses render clearly marked confirmation documents", () => {
  const failed = renderPaymentDocument({ ...base, status: "failed" }).toString("latin1");
  assert.match(failed, /FAILED TRANSACTION CONFIRMATION/);
  assert.ok(!failed.includes("(PAYMENT RECEIPT)"));

  const cancelled = renderPaymentDocument({ ...base, status: "cancelled" }).toString("latin1");
  assert.match(cancelled, /CANCELLED PAYMENT CONFIRMATION/);
  assert.ok(!cancelled.includes("(PAYMENT RECEIPT)"));
});

test("non-terminal statuses have no document kind and cannot render", () => {
  assert.equal(documentKindForStatus("pending"), null);
  assert.equal(documentKindForStatus("processing"), null);
  assert.equal(documentKindForStatus("requires_action"), null);
  assert.throws(() =>
    renderPaymentDocument({ ...base, status: "pending" }),
  );
});

test("disputed payments produce a receipt that explains the dispute, not a failure document", () => {
  assert.equal(documentKindForStatus("disputed"), "paid_receipt");
  const pdf = renderPaymentDocument({ ...base, status: "disputed" }).toString("latin1");
  assert.match(pdf, /PAYMENT RECEIPT/);
  assert.match(pdf, /subject to a customer dispute/);
});

test("refunded payments keep a receipt and state the refund", () => {
  for (const status of ["refunded", "partially_refunded"] as const) {
    const pdf = renderPaymentDocument({ ...base, status }).toString("latin1");
    assert.match(pdf, /PAYMENT RECEIPT/);
    assert.match(pdf, /refunded/);
  }
});
