import test from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import type { PaymentLink } from "../../src/contracts/index.js";
import type {
  CheckoutSubmissionSnapshot,
  PaymentLinkExportPayment,
} from "../../src/server/data/types.js";
import {
  buildCustomerFieldCatalog,
  buildPaymentReport,
  safeSpreadsheetText,
  transactionColumnCatalog,
} from "../../src/server/reports/payment-link-report.js";
import { renderPaymentReportPdf } from "../../src/server/reports/payment-link-report-pdf.js";
import { renderPaymentReportXlsx } from "../../src/server/reports/payment-link-report-xlsx.js";

const LINK: PaymentLink = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  code: "lnk_school",
  title: "School Registration",
  description: null,
  amountMinor: 500000,
  currency: "NGN",
  status: "active",
  customFields: [
    { id: "reg", label: "Registration Number", type: "text", required: true },
    { id: "guardian", label: "Guardian Phone", type: "number", required: true },
    {
      id: "legacy",
      label: "Old Programme Choice",
      type: "select",
      required: false,
      options: ["Science", "Arts"],
    },
  ],
  collectName: true,
  collectEmail: true,
  collectPhone: true,
  expiresAt: null,
  formVersion: 3,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

function payment(
  id: string,
  overrides: Partial<PaymentLinkExportPayment> = {},
): PaymentLinkExportPayment {
  return {
    id,
    reference: `SHX-${id}`,
    status: "successful",
    amountMinor: 500000,
    currency: "NGN",
    baseAmountMinor: 500000,
    baseCurrency: "NGN",
    customerName: `Customer ${id}`,
    customerEmail: `${id}@example.com`,
    customerPhone: "08012345678",
    paymentMethod: "card",
    customFields: {},
    refundedMinor: 0,
    commissionMinor: 5_000,
    createdAt: "2026-12-10T12:00:00.000Z",
    verifiedAt: "2026-12-10T12:05:00.000Z",
    ...overrides,
  };
}

function submission(
  id: string,
  paymentId: string,
  overrides: Partial<CheckoutSubmissionSnapshot> = {},
): CheckoutSubmissionSnapshot {
  return {
    id,
    paymentId,
    fieldSnapshot: LINK.customFields,
    answers: { reg: "REG-1", guardian: "0801 234 5678" },
    customerName: "Ada Lovelace",
    customerEmail: "ada@example.com",
    customerPhone: "+234 801 234 5678",
    createdAt: "2026-12-10T12:00:00.000Z",
    ...overrides,
  };
}

function unzip(buffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let offset = 0;
  while (
    offset + 30 <= buffer.length &&
    buffer.readUInt32LE(offset) === 0x04034b50
  ) {
    const method = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const uncompressedSize = buffer.readUInt32LE(offset + 22);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const name = buffer.toString("utf8", offset + 30, offset + 30 + nameLength);
    const dataStart = offset + 30 + nameLength + extraLength;
    const raw = buffer.subarray(dataStart, dataStart + compressedSize);
    const data = method === 8 ? inflateRawSync(raw) : Buffer.from(raw);
    assert.equal(data.length, uncompressedSize, `size for ${name}`);
    entries.set(name, data);
    offset = dataStart + compressedSize;
  }
  return entries;
}

test("customer field catalog follows merchant order and keeps legacy fields", () => {
  const catalog = buildCustomerFieldCatalog(LINK, [
    submission("s1", "p1", {
      fieldSnapshot: [
        ...LINK.customFields,
        { id: "removed", label: "Removed Field", type: "text", required: false },
      ],
    }),
  ]);

  assert.deepEqual(
    catalog.map((field) => [field.id, field.label]),
    [
      ["customer.name", "Full Name"],
      ["customer.email", "Email Address"],
      ["customer.phone", "Phone Number"],
      ["custom.reg", "Registration Number"],
      ["custom.guardian", "Guardian Phone"],
      ["custom.legacy", "Old Programme Choice"],
      ["custom.removed", "Removed Field"],
    ],
  );
});

test("selected customer fields are the only customer columns exported", () => {
  const report = buildPaymentReport({
    link: LINK,
    payments: [
      payment("p1"),
      payment("p2", {
        status: "partially_refunded",
        refundedMinor: 200000,
        currency: "USD",
        amountMinor: 100000,
      }),
    ],
    submissions: [submission("s1", "p1")],
    statuses: ["successful", "partially_refunded"],
    customerFieldIds: ["customer.name", "custom.reg"],
    transactionColumnIds: ["reference", "status", "amount", "currency"],
    generatedAt: new Date("2026-12-14T09:00:00.000Z"),
  });

  assert.deepEqual(
    report.columns.map((column) => column.id),
    ["reference", "status", "amount", "currency", "customer.name", "custom.reg"],
  );
  assert.equal(report.columns.some((column) => column.id === "customer.email"), false);
  assert.equal(report.columns.some((column) => column.id === "customer.phone"), false);

  assert.deepEqual(report.rows[0]!.values, [
    "SHX-p1",
    "Successful",
    5000,
    "NGN",
    "Ada Lovelace",
    "REG-1",
  ]);
  // No submission for p2: customer values stay empty instead of inventing data.
  assert.equal(report.rows[1]!.values[4], "Customer p2");
  assert.equal(report.rows[1]!.values[5], null);
});

test("XLSX is a real OOXML workbook with typed cells and safe text", () => {
  const report = buildPaymentReport({
    link: LINK,
    payments: [
      payment("p1", {
        customFields: { reg: "=HYPERLINK(\"http://evil\")" },
      }),
    ],
    submissions: [
      submission("s1", "p1", {
        answers: { reg: "=1+1", guardian: "@SUM(1,2)" },
      }),
    ],
    statuses: ["successful"],
    customerFieldIds: ["custom.reg", "custom.guardian"],
    transactionColumnIds: ["reference", "amount", "currency", "createdAt"],
    generatedAt: new Date("2026-12-14T09:00:00.000Z"),
  });

  const workbook = unzip(renderPaymentReportXlsx(report));
  assert.ok(workbook.has("[Content_Types].xml"));
  assert.ok(workbook.has("xl/workbook.xml"));
  assert.ok(workbook.has("xl/styles.xml"));
  const sheet = workbook.get("xl/worksheets/sheet1.xml")!.toString("utf8");

  assert.match(sheet, /SHONAX/);
  assert.match(sheet, /Payment Report/);
  assert.match(sheet, /Registration Number/);
  // Formula characters are forced to text.
  assert.match(sheet, /&apos;=1\+1/);
  assert.match(sheet, /&apos;@SUM\(1,2\)/);
  assert.doesNotMatch(sheet, /<f>/);
  // Amount is numeric, date is an Excel serial number.
  assert.match(sheet, /<c r="[A-Z]+8" s="5"><v>5000<\/v><\/c>/);
  assert.match(sheet, /<c r="[A-Z]+8" s="6"><v>\d+(\.\d+)?<\/v><\/c>/);
});

test("PDF report is a valid multi-line PDF document", () => {
  const report = buildPaymentReport({
    link: LINK,
    payments: [payment("p1"), payment("p2", { status: "failed" })],
    submissions: [submission("s1", "p1")],
    statuses: ["successful", "failed"],
    customerFieldIds: ["customer.email", "custom.reg"],
    transactionColumnIds: ["reference", "status", "amount", "currency", "createdAt"],
    generatedAt: new Date("2026-12-14T09:00:00.000Z"),
  });

  const pdf = renderPaymentReportPdf(report);
  const text = pdf.toString("latin1");
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  assert.match(text, /\/Type \/Catalog/);
  assert.match(text, /\/Count 1/);
  assert.match(text, /SHONAX/);
  assert.match(text, /Payment Report/);
  assert.match(text, /Page 1 of 1/);
  assert.match(text, /xref/);
});

test("reports with more than 1,000 payment rows are not truncated", () => {
  const payments = Array.from({ length: 1001 }, (_, index) =>
    payment(`p${index}`, {
      reference: `SHX-${String(index).padStart(5, "0")}`,
      currency: index % 2 === 0 ? "NGN" : "USD",
    }),
  );

  const report = buildPaymentReport({
    link: LINK,
    payments,
    submissions: [],
    statuses: ["successful"],
    customerFieldIds: [],
    transactionColumnIds: ["reference", "amount", "currency"],
    generatedAt: new Date("2026-12-14T09:00:00.000Z"),
  });

  assert.equal(report.rows.length, 1001);

  const workbook = unzip(renderPaymentReportXlsx(report));
  const sheet = workbook.get("xl/worksheets/sheet1.xml")!.toString("utf8");
  const dataRows = [...sheet.matchAll(/<row r="(\d+)"/g)].map((match) =>
    Number(match[1]),
  );
  // 5 metadata rows + spacer + header + 1,001 records.
  assert.equal(dataRows.at(-1), 1008);

  const pdf = renderPaymentReportPdf(report).toString("latin1");
  const pageCount = Number(/\/Count (\d+)/.exec(pdf)?.[1] ?? 0);
  assert.ok(pageCount > 1, "large PDF spans multiple pages");
  assert.match(pdf, new RegExp(`Page 1 of ${pageCount}`));
});

test("spreadsheet text is escaped for formula-leading values", () => {
  for (const value of ["=1+1", "+1", "-1", "@cmd", "\t=1", "\r=1"]) {
    assert.equal(safeSpreadsheetText(value).startsWith("'"), true, value);
  }
  assert.equal(safeSpreadsheetText("Normal text"), "Normal text");
  assert.equal(safeSpreadsheetText("08012345678"), "08012345678");
});

test("per-link report keeps its columns and exposes commission as its own column", () => {
  // Merchant-wide reports never include this column; the per-link report is
  // the only one that does, and it is never folded into the amount.
  const ids = transactionColumnCatalog().map((column) => column.id);
  assert.deepEqual(ids, [
    "reference",
    "status",
    "amount",
    "currency",
    "refundedAmount",
    "netAmount",
    "commission",
    "createdAt",
    "verifiedAt",
    "paymentMethod",
  ]);

  const report = buildPaymentReport({
    link: LINK,
    payments: [payment("p1", { commissionMinor: 12_345 })],
    submissions: [],
    statuses: ["successful"],
    customerFieldIds: [],
    transactionColumnIds: ["amount", "commission"],
    generatedAt: new Date("2026-12-14T09:00:00.000Z"),
  });
  // amount 500000 minor and commission 12345 minor, both in major units.
  assert.deepEqual(report.rows[0]!.values, [5_000, 123.45]);
});
