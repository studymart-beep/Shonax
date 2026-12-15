import { deflateSync } from "node:zlib";
import { PDF_UNICODE_FONT as FONT } from "./pdf-font-data.js";

/**
 * Embeddable Unicode font for the hand-built PDFs.
 *
 * Helvetica/WinAnsi cannot draw the naira sign (₦). Text that contains a
 * character outside printable ASCII is therefore rendered with this subsetted
 * TrueType font using Identity-H encoding (2-byte glyph ids). Plain ASCII
 * keeps using Helvetica, so existing PDF text stays readable and unchanged.
 */

const fontBytes = Buffer.from(FONT.base64, "base64");
const FALLBACK_CODEPOINT = 63; // "?"

function hex4(value: number): string {
  return value.toString(16).padStart(4, "0");
}

/**
 * True when the text cannot be represented with Helvetica/WinAnsi.
 *
 * Latin-1 (up to U+00FF) is drawn by Helvetica through octal escapes, so only
 * characters beyond it (the naira sign is U+20A6) need the embedded font.
 */
export function hasUnicodePdfText(text: string): boolean {
  for (const character of text) {
    if ((character.codePointAt(0) ?? 0) > 0xff) return true;
  }
  return false;
}

/** Encode text as an Identity-H hex string of glyph ids. */
export function encodeUnicodePdfText(text: string): string {
  let hex = "";
  for (const character of text) {
    const codepoint = character.codePointAt(0) ?? FALLBACK_CODEPOINT;
    const glyphId =
      FONT.cmap[codepoint] ?? FONT.cmap[FALLBACK_CODEPOINT] ?? 0;
    hex += hex4(glyphId);
  }
  return `<${hex}>`;
}

function widthsEntry(): string {
  return Object.entries(FONT.widths)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([glyphId, width]) => `${glyphId} [${width}]`)
    .join(" ");
}

function toUnicodeCMap(): string {
  const blocks: string[] = [];
  for (let index = 0; index < FONT.toUnicode.length; index += 100) {
    const slice = FONT.toUnicode.slice(index, index + 100);
    blocks.push(
      `${slice.length} beginbfchar\n${slice
        .map(([glyphId, codepoint]) => `<${hex4(glyphId)}> <${hex4(codepoint)}>`)
        .join("\n")}\nendbfchar`,
    );
  }

  return [
    "/CIDInit /ProcSet findresource begin",
    "12 dict begin",
    "begincmap",
    "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
    "/CMapName /Adobe-Identity-UCS def",
    "/CMapType 2 def",
    "1 begincodespacerange",
    "<0000> <FFFF>",
    "endcodespacerange",
    ...blocks,
    "endcmap",
    "CMapName currentdict /CMap defineresource pop",
    "end",
    "end",
  ].join("\n");
}

export type UnicodeFontObjects = {
  /** Object id to reference from a page's /Font resource dictionary. */
  fontResourceId: number;
  objects: Array<{ id: number; body: string }>;
};

/**
 * Build the five PDF objects for the embedded font, starting at
 * `firstObjectId` (FontFile2, descriptor, CIDFont, Type0, ToUnicode).
 */
export function buildUnicodeFontObjects(
  firstObjectId: number,
): UnicodeFontObjects {
  const fontFileId = firstObjectId;
  const descriptorId = firstObjectId + 1;
  const cidFontId = firstObjectId + 2;
  const type0Id = firstObjectId + 3;
  const toUnicodeId = firstObjectId + 4;

  const compressed = deflateSync(fontBytes);
  const cmap = toUnicodeCMap();

  const objects = [
    {
      id: fontFileId,
      body: `<< /Length ${compressed.length} /Filter /FlateDecode /Length1 ${fontBytes.length} >>\nstream\n${compressed.toString(
        "latin1",
      )}\nendstream`,
    },
    {
      id: descriptorId,
      body: `<< /Type /FontDescriptor /FontName /SHONAXSans /Flags 32 /FontBBox [${FONT.bbox.join(
        " ",
      )}] /ItalicAngle 0 /Ascent ${FONT.ascent} /Descent ${FONT.descent} /CapHeight ${FONT.capHeight} /StemV 80 /FontFile2 ${fontFileId} 0 R >>`,
    },
    {
      id: cidFontId,
      body: `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /SHONAXSans /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptorId} 0 R /W [${widthsEntry()}] /CIDToGIDMap /Identity >>`,
    },
    {
      id: type0Id,
      body: `<< /Type /Font /Subtype /Type0 /BaseFont /SHONAXSans /Encoding /Identity-H /DescendantFonts [${cidFontId} 0 R] /ToUnicode ${toUnicodeId} 0 R >>`,
    },
    {
      id: toUnicodeId,
      body: `<< /Length ${Buffer.byteLength(
        cmap,
        "latin1",
      )} >>\nstream\n${cmap}\nendstream`,
    },
  ];

  return { fontResourceId: type0Id, objects };
}
