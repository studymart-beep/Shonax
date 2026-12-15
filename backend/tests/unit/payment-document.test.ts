import test from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import {
  documentKindForStatus,
  formatDocumentAmount,
  renderPaymentDocument,
} from "../../src/server/receipts/payment-document.js";
import { encodeUnicodePdfText } from "../../src/server/receipts/pdf-unicode-font.js";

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
  // Naira text is rendered with the embedded Unicode font (hex glyph ids),
  // because Helvetica cannot draw ₦.
  assert.ok(
    text.includes(encodeUnicodePdfText("Merchant amount: ₦100.00")),
    "naira amount is encoded with the Unicode font",
  );
  assert.match(text, /\/Subtype \/CIDFontType2/);
  assert.match(text, /\/ToUnicode/);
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

test("naira uses ₦ while genuine foreign currencies keep their ISO code", () => {
  assert.equal(formatDocumentAmount(10_000, "NGN"), "₦100.00");
  assert.equal(formatDocumentAmount(123_456_789, "NGN"), "₦1,234,567.89");
  assert.equal(formatDocumentAmount(10_000, "USD"), "USD 100.00");
  assert.equal(formatDocumentAmount(10_000, "GHS"), "GHS 100.00");
});

test("the embedded Unicode font is a valid TrueType stream mapped back to ₦", () => {
  const text = renderPaymentDocument({ ...base, status: "successful" }).toString(
    "latin1",
  );
  const match =
    /<< \/Length (\d+) \/Filter \/FlateDecode \/Length1 (\d+) >>\nstream\n([\s\S]*?)\nendstream/.exec(
      text,
    );
  assert.ok(match, "font stream exists");
  const compressed = Buffer.from(match![3]!, "latin1");
  const font = inflateSync(compressed);
  assert.equal(font.length, Number(match![2]));
  // TrueType sfnt version 1.0.
  assert.equal(font.subarray(0, 4).toString("hex"), "00010000");
  // The ToUnicode CMap maps the naira glyph back to U+20A6.
  assert.match(text, /<[0-9a-f]{4}> <20a6>/);
});
