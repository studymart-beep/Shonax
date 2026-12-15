import type { PaymentStatus } from "../../contracts/index.js";

export type PaymentDocumentInput = {
  status: PaymentStatus;
  reference: string;
  /** Merchant requested amount. */
  amountMinor: number;
  /** Fee-inclusive total the buyer paid, when the provider reported it. */
  chargedAmountMinor?: number | null;
  /** Provider processing fee, when reported. Never SHONAX commission. */
  processingFeeMinor?: number | null;
  currency: string;
  businessName: string | null;
  description: string | null;
  customerName: string | null;
  customerEmail: string | null;
  paymentMethod: string | null;
  createdAt: string;
  verifiedAt: string | null;
};

export type PaymentDocumentKind = "paid_receipt" | "failed_confirmation" | "cancelled_confirmation";

export function documentKindForStatus(
  status: PaymentStatus,
): PaymentDocumentKind | null {
  switch (status) {
    case "successful":
    case "refunded":
    case "partially_refunded":
    case "disputed":
      // A disputed payment was successfully collected first; the dispute is
      // a later process, not a failed charge.
      return "paid_receipt";
    case "failed":
      return "failed_confirmation";
    case "cancelled":
      return "cancelled_confirmation";
    default:
      return null;
  }
}

const TITLES: Record<PaymentDocumentKind, string> = {
  paid_receipt: "PAYMENT RECEIPT",
  failed_confirmation: "FAILED TRANSACTION CONFIRMATION",
  cancelled_confirmation: "CANCELLED PAYMENT CONFIRMATION",
};

function escapePdfText(value: string): string {
  return value
    .replace(/[^\x20-\x7E]/g, (ch) => {
      // Keep printable ASCII; replace anything else with a safe marker so
      // names/titles with accents never corrupt the content stream.
      return ch.length === 1 && ch.charCodeAt(0) > 127 ? "-" : ch;
    })
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function formatAmount(amountMinor: number, currency: string): string {
  const sign = amountMinor < 0 ? "-" : "";
  const abs = Math.abs(amountMinor);
  const major = Math.floor(abs / 100);
  const minor = abs % 100;
  return `${sign}${currency} ${major}.${String(minor).padStart(2, "0")}`;
}

function wrapLine(line: string, width = 92): string[] {
  if (line.length <= width) return [line];
  const out: string[] = [];
  let rest = line;
  while (rest.length > width) {
    const cut = rest.lastIndexOf(" ", width);
    const at = cut > 40 ? cut : width;
    out.push(rest.slice(0, at).trimEnd());
    rest = rest.slice(at).trimStart();
  }
  if (rest) out.push(rest);
  return out;
}

/**
 * Render a one-page PDF payment document from a verified database record.
 * Dependency-free by design: a minimal PDF 1.4 file with a single Helvetica
 * content stream, valid on Android/iOS/desktop viewers. Generation is pure
 * and idempotent — the same record always yields the same document body.
 */
export function renderPaymentDocument(input: PaymentDocumentInput): Buffer {
  const kind = documentKindForStatus(input.status);
  if (!kind) {
    throw new Error("Payment documents require a terminal verified status.");
  }

  const amount = formatAmount(input.amountMinor, input.currency);
  const verifiedLine =
    input.verifiedAt ?? input.createdAt;

  const lines: Array<{ text: string; size: number; gapBefore: number }> = [];
  const push = (text: string, size = 12, gapBefore = 0) => {
    for (const part of wrapLine(text)) lines.push({ text: part, size, gapBefore });
    lines[lines.length - 1]!.gapBefore = gapBefore;
  };

  push("SHONAX", 22, 0);
  push("Payments Made Simple", 11, 2);
  push(TITLES[kind], 18, 22);
  if (input.status === "refunded") {
    push("This payment was refunded after successful payment.", 12, 4);
  } else if (input.status === "partially_refunded") {
    push("This payment was partially refunded after successful payment.", 12, 4);
  } else if (input.status === "disputed") {
    push(
      "This payment was successfully collected and is now subject to a customer dispute.",
      12,
      4,
    );
  }
  push(`Status: ${input.status.toUpperCase()}`, 12, 10);
  push(`Business: ${input.businessName?.trim() || "SHONAX merchant"}`, 12, 14);
  if (input.description?.trim()) {
    push(`Payment for: ${input.description.trim()}`, 12, 4);
  }
  push(`Merchant amount: ${amount}`, 14, 14);
  const charged = input.chargedAmountMinor ?? null;
  const fee = input.processingFeeMinor ?? null;
  if (charged !== null && charged !== input.amountMinor) {
    if (fee !== null && fee > 0) {
      push(`Processing fee: ${formatAmount(fee, input.currency)}`, 12, 4);
    }
    push(`Total paid by customer: ${formatAmount(charged, input.currency)}`, 12, 4);
  }
  push(`Transaction reference: ${input.reference}`, 12, 8);
  push(`Date: ${verifiedLine}`, 12, 4);
  push(`Payment method: ${input.paymentMethod?.trim() || "Not provided"}`, 12, 4);
  if (input.customerName?.trim()) {
    push(`Customer: ${input.customerName.trim()}`, 12, 4);
  }
  if (input.customerEmail?.trim()) {
    push(`Customer email: ${input.customerEmail.trim()}`, 12, 4);
  }
  push(
    kind === "paid_receipt"
      ? "Thank you. This receipt confirms a payment verified by SHONAX."
      : kind === "failed_confirmation"
        ? "This document confirms the transaction attempt ended without a successful payment. No payment was received for this reference."
        : "This document confirms the payment was cancelled or abandoned and was not completed. No payment was received for this reference.",
    11,
    18,
  );

  const pageWidth = 595;
  const pageHeight = 842;
  let y = pageHeight - 64;
  const commands: string[] = [];
  for (const line of lines) {
    y -= line.gapBefore;
    if (y < 56) break;
    commands.push(
      `BT /F1 ${line.size} Tf 48 ${Math.round(y)} Td (${escapePdfText(line.text)}) Tj ET`,
    );
    y -= line.size + 6;
  }
  const content = `${commands.join("\n")}\n`;

  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [3 0 R] /Count 1 >>`,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${Buffer.byteLength(content, "utf8")} >>\nstream\n${content}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}
