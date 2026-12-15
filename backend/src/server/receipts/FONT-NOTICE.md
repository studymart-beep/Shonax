# Embedded PDF font

`pdf-font-data.ts` contains a **subset of Roboto**, distributed under the
Apache License 2.0 (see `APACHE-2.0.txt` in this directory).

- Font: Roboto (Google).
- Modification: subset to printable Latin-1, the naira sign (U+20A6) and a few
  punctuation characters; hinting removed. No glyph outlines were redesigned.
- Purpose: the PDF generators use Helvetica for plain ASCII, which cannot draw
  the naira sign. Text containing ₦ is rendered with this embedded subset
  instead.
- The font is embedded only inside generated PDF documents. It is never served
  as a web font and is not used by the SHONAX website.
