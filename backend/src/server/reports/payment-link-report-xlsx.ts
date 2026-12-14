import { createZip } from "./zip.js";
import {
  formatReportDate,
  safeSpreadsheetText,
  statusLabels,
  type PaymentReport,
} from "./payment-link-report.js";

type Cell =
  | { type: "blank" }
  | { type: "string"; value: string; style: number }
  | { type: "number"; value: number; style: number }
  | { type: "date"; value: string; style: number };

const STYLE = {
  title: 1,
  subtitle: 2,
  header: 3,
  text: 4,
  amount: 5,
  date: 6,
} as const;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function columnLetter(index: number): string {
  let value = index;
  let output = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    output = String.fromCharCode(65 + remainder) + output;
    value = Math.floor((value - 1) / 26);
  }
  return output;
}

function cellReference(column: number, row: number): string {
  return `${columnLetter(column)}${row}`;
}

/** Excel serial date (1900 date system) from an ISO timestamp. */
export function excelSerialDate(iso: string): number | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const utc = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
  );
  return utc / 86_400_000 + 25_569;
}

function renderCell(reference: string, cell: Cell): string {
  if (cell.type === "blank") return "";
  if (cell.type === "string") {
    return `<c r="${reference}" s="${cell.style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
      cell.value,
    )}</t></is></c>`;
  }
  if (cell.type === "date") {
    const serial = excelSerialDate(cell.value);
    if (serial === null) return "";
    return `<c r="${reference}" s="${cell.style}"><v>${serial.toFixed(10)}</v></c>`;
  }
  return `<c r="${reference}" s="${cell.style}"><v>${cell.value}</v></c>`;
}

function renderRow(rowNumber: number, cells: Cell[]): string {
  const rendered = cells
    .map((cell, index) => renderCell(cellReference(index + 1, rowNumber), cell))
    .join("");
  if (!rendered) return "";
  return `<row r="${rowNumber}">${rendered}</row>`;
}

function sheetXml(report: PaymentReport): string {
  const rows: string[] = [];
  let rowNumber = 1;

  rows.push(
    renderRow(rowNumber++, [{ type: "string", value: "SHONAX", style: STYLE.title }]),
  );
  rows.push(
    renderRow(rowNumber++, [
      { type: "string", value: "Payment Report", style: STYLE.subtitle },
    ]),
  );
  rows.push(
    renderRow(rowNumber++, [
      {
        type: "string",
        value: safeSpreadsheetText(
          `Payment link: ${report.linkTitle} (${report.linkCode})`,
        ),
        style: STYLE.subtitle,
      },
    ]),
  );
  rows.push(
    renderRow(rowNumber++, [
      {
        type: "string",
        value: safeSpreadsheetText(
          `Selected statuses: ${statusLabels(report.statuses)}`,
        ),
        style: STYLE.subtitle,
      },
    ]),
  );
  rows.push(
    renderRow(rowNumber++, [
      {
        type: "string",
        value: `Generated: ${formatReportDate(report.generatedAt.toISOString())} · Amounts are net after refunds · Currencies are never combined`,
        style: STYLE.subtitle,
      },
    ]),
  );

  rowNumber += 1; // spacer
  const headerRow = rowNumber;
  rows.push(
    renderRow(
      rowNumber++,
      report.columns.map((column) => ({
        type: "string",
        value: safeSpreadsheetText(column.label),
        style: STYLE.header,
      })),
    ),
  );

  for (const row of report.rows) {
    const cells: Cell[] = report.columns.map((column, index) => {
      const value = row.values[index];
      if (value === null || value === undefined || value === "") {
        return { type: "blank" };
      }
      if (column.kind === "amount") {
        return { type: "number", value: Number(value), style: STYLE.amount };
      }
      if (column.kind === "date") {
        return { type: "date", value: String(value), style: STYLE.date };
      }
      return {
        type: "string",
        value: safeSpreadsheetText(String(value)),
        style: STYLE.text,
      };
    });
    rows.push(renderRow(rowNumber++, cells));
  }

  // Widths from the header and a bounded sample of data, capped for usability.
  const widths = report.columns.map((column, index) => {
    let longest = column.label.length;
    for (const row of report.rows.slice(0, 200)) {
      const value = row.values[index];
      if (value !== null && value !== undefined) {
        longest = Math.max(longest, String(value).length);
      }
    }
    return Math.min(45, Math.max(10, longest + 2));
  });

  const lastColumn = columnLetter(Math.max(1, report.columns.length));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${widths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join("")}</cols>
<sheetData>${rows.join("")}</sheetData>
<autoFilter ref="A${headerRow}:${lastColumn}${headerRow}"/>
</worksheet>`;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm"/></numFmts>
<fonts count="4">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="16"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FF0F3D2A"/><name val="Calibri"/></font>
</fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7F0EA"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD9E2DC"/></left><right style="thin"><color rgb="FFD9E2DC"/></right><top style="thin"><color rgb="FFD9E2DC"/></top><bottom style="thin"><color rgb="FFD9E2DC"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/**
 * Real XLSX workbook (ZIP + OOXML parts), not a renamed CSV.
 * Dates are Excel serial numbers with a date format; amounts are numeric.
 */
export function renderPaymentReportXlsx(report: PaymentReport): Buffer {
  const files = [
    {
      name: "[Content_Types].xml",
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`, "utf8"),
    },
    {
      name: "_rels/.rels",
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`, "utf8"),
    },
    {
      name: "xl/workbook.xml",
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Payment Report" sheetId="1" r:id="rId1"/></sheets>
</workbook>`, "utf8"),
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`, "utf8"),
    },
    {
      name: "xl/worksheets/sheet1.xml",
      data: Buffer.from(sheetXml(report), "utf8"),
    },
    {
      name: "xl/styles.xml",
      data: Buffer.from(STYLES_XML, "utf8"),
    },
  ];

  return createZip(files);
}
