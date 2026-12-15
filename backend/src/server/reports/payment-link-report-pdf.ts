import { currencyMinorUnit } from "../payments/currency-service.js";
import {
  buildUnicodeFontObjects,
  encodeUnicodePdfText,
  hasUnicodePdfText,
} from "../receipts/pdf-unicode-font.js";
import {
  formatReportDate,
  statusLabels,
  type PaymentReport,
  type ReportColumn,
} from "./payment-link-report.js";

const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;
const MARGIN = 36;
const FOOTER_HEIGHT = 26;
const TABLE_FONT_SIZE = 7.5;
const HEADER_HEIGHT = 104;

function pdfEscape(value: string): string {
  let output = "";
  for (const character of value) {
    const code = character.codePointAt(0) ?? 63;
    if (character === "\\" || character === "(" || character === ")") {
      output += `\\${character}`;
    } else if (code >= 32 && code <= 126) {
      output += character;
    } else if (code <= 255) {
      // Helvetica uses WinAnsi; Latin-1 octal escapes keep accents readable.
      output += `\\${code.toString(8).padStart(3, "0")}`;
    } else {
      output += "?";
    }
  }
  return output;
}

function textAt(
  text: string,
  x: number,
  y: number,
  size: number,
  bold = false,
): string {
  // Helvetica cannot draw ₦ (or other non-WinAnsi characters): use the
  // embedded Unicode font for those strings. Plain ASCII keeps Helvetica.
  if (hasUnicodePdfText(text)) {
    return `BT /F3 ${size} Tf 1 0 0 1 ${x} ${y} Tm ${encodeUnicodePdfText(
      text,
    )} Tj ET`;
  }
  return `BT /${bold ? "F2" : "F1"} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfEscape(
    text,
  )}) Tj ET`;
}

function shadeRect(x: number, y: number, width: number, height: number, gray: number): string {
  return `${gray} ${gray} ${gray} rg ${x} ${y} ${width} ${height} re f 0 0 0 rg`;
}

function rowLine(x: number, y: number, width: number): string {
  return `0.88 0.88 0.88 RG 0.5 w ${x} ${y} m ${x + width} ${y} l S`;
}

function wrapCell(text: string, maxCharacters: number, maxLines: number): string[] {
  if (!text) return [""];
  const lines: string[] = [];
  let current = "";

  const pushWord = (word: string) => {
    let rest = word;
    while (rest.length > maxCharacters) {
      if (current) {
        lines.push(current);
        current = "";
      }
      lines.push(rest.slice(0, maxCharacters));
      rest = rest.slice(maxCharacters);
    }
    if (!rest) return;
    const candidate = current ? `${current} ${rest}` : rest;
    if (candidate.length <= maxCharacters) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = rest;
    }
  };

  for (const word of text.split(/\s+/)) {
    if (lines.length >= maxLines) break;
    pushWord(word);
  }
  if (current && lines.length < maxLines) lines.push(current);

  if (lines.length === maxLines) {
    const joined = lines.join(" ");
    if (joined.length < text.length) {
      const last = lines[maxLines - 1]!;
      lines[maxLines - 1] =
        last.length >= maxCharacters
          ? `${last.slice(0, Math.max(0, maxCharacters - 3))}...`
          : `${last}...`;
    }
  }
  return lines.length > 0 ? lines : [""];
}

function columnWeight(column: ReportColumn): number {
  if (column.kind === "amount") return 1.1;
  if (column.kind === "currency") return 0.6;
  if (column.kind === "date") return 1.3;
  if (column.kind === "status") return 1;
  if (column.id === "reference") return 1.5;
  return 1.2;
}

function columnWidths(columns: ReportColumn[], contentWidth: number): number[] {
  const weights = columns.map(columnWeight);
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const raw = weights.map((weight) => (weight / total) * contentWidth);
  const clamped = raw.map((width) => Math.max(24, width));
  const scale = contentWidth / clamped.reduce((sum, width) => sum + width, 0);
  return clamped.map((width) => width * scale);
}

function majorAmountText(value: number, currency: string): string {
  const code = currency.toUpperCase();
  const exponent = currencyMinorUnit(code);
  const amount = value.toLocaleString("en-US", {
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  });
  // Naira uses ₦; every other currency keeps its explicit ISO code so a
  // genuine foreign amount is never relabelled as naira.
  return code === "NGN" ? `₦${amount}` : `${code} ${amount}`;
}

function cellText(
  column: ReportColumn,
  value: string | number | null,
  currency: string,
): string {
  if (value === null || value === undefined || value === "") return "";
  if (column.kind === "amount") return majorAmountText(Number(value), currency);
  if (column.kind === "date") return formatReportDate(String(value));
  return String(value);
}

/**
 * Multi-page landscape PDF report. Dependency-free like the receipt
 * generator: each page has its own content stream, repeated table header and
 * "Page X of Y" footer.
 */
export function renderPaymentReportPdf(report: PaymentReport): Buffer {
  const columns = report.columns;
  const widths = columnWidths(columns, PAGE_WIDTH - MARGIN * 2);
  const pages: string[][] = [];
  let commands: string[] = [];
  pages.push(commands);
  let y = PAGE_HEIGHT - MARGIN;

  const add = (command: string) => commands.push(command);

  const drawHeader = () => {
    add(textAt("SHONAX", MARGIN, y - 18, 18, true));
    add(textAt("Payment Report", MARGIN, y - 36, 12));
    add(
      textAt(
        report.linkTitle.length > 110
          ? `${report.linkTitle.slice(0, 107)}...`
          : report.linkTitle,
        MARGIN,
        y - 52,
        10,
        true,
      ),
    );
    add(textAt(`Selected statuses: ${statusLabels(report.statuses)}`, MARGIN, y - 66, 8));
    add(
      textAt(
        `Generated: ${formatReportDate(report.generatedAt.toISOString())} · Amounts are net after refunds · Currencies are never combined`,
        MARGIN,
        y - 78,
        8,
      ),
    );
    y -= HEADER_HEIGHT;
  };

  const drawTableHeader = () => {
    add(shadeRect(MARGIN, y - 16, PAGE_WIDTH - MARGIN * 2, 16, 0.92));
    let x = MARGIN;
    columns.forEach((column, index) => {
      const width = widths[index]!;
      const lines = wrapCell(
        column.label,
        Math.max(4, Math.floor((width - 6) / (TABLE_FONT_SIZE * 0.52))),
        1,
      );
      add(textAt(lines[0] ?? "", x + 3, y - 11, TABLE_FONT_SIZE, true));
      x += width;
    });
    y -= 18;
  };

  const newPage = () => {
    commands = [];
    pages.push(commands);
    y = PAGE_HEIGHT - MARGIN;
    drawHeader();
    drawTableHeader();
  };

  drawHeader();
  drawTableHeader();

  report.rows.forEach((row, rowIndex) => {
    const cellLines = columns.map((column, index) =>
      wrapCell(
        cellText(column, row.values[index] ?? null, row.currency),
        Math.max(4, Math.floor((widths[index]! - 6) / (TABLE_FONT_SIZE * 0.52))),
        2,
      ),
    );
    const lineCount = Math.max(...cellLines.map((lines) => lines.length), 1);
    const rowHeight = lineCount * 9 + 5;

    if (y - rowHeight < MARGIN + FOOTER_HEIGHT) {
      newPage();
    }

    if (rowIndex % 2 === 1) {
      add(shadeRect(MARGIN, y - rowHeight, PAGE_WIDTH - MARGIN * 2, rowHeight, 0.975));
    }

    let x = MARGIN;
    cellLines.forEach((lines, index) => {
      lines.forEach((line, lineIndex) => {
        add(textAt(line, x + 3, y - 10 - lineIndex * 9, TABLE_FONT_SIZE));
      });
      x += widths[index]!;
    });

    y -= rowHeight;
    add(rowLine(MARGIN, y, PAGE_WIDTH - MARGIN * 2));
  });

  if (report.rows.length === 0) {
    add(textAt("No payment records matched the selected statuses.", MARGIN, y - 20, 10));
  }

  pages.forEach((page, index) => {
    page.push(
      textAt(
        `SHONAX · ${report.linkCode} · Page ${index + 1} of ${pages.length}`,
        MARGIN,
        20,
        8,
      ),
    );
  });

  const pageIds = pages.map((_, index) => 5 + index * 2);
  // The embedded Unicode font (for ₦) follows the page/content objects.
  const unicodeFont = buildUnicodeFontObjects(5 + pages.length * 2);
  const objects: string[] = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds
    .map((id) => `${id} 0 R`)
    .join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

  pages.forEach((page, index) => {
    const pageId = 5 + index * 2;
    const contentId = pageId + 1;
    const content = `${page.join("\n")}\n`;
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 ${unicodeFont.fontResourceId} 0 R >> >> >>`;
    objects[contentId] =
      `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}endstream`;
  });

  for (const object of unicodeFont.objects) {
    objects[object.id] = object.body;
  }

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let index = 1; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index} 0 obj\n${objects[index]}\nendobj\n`;
  }

  const xrefStart = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}
