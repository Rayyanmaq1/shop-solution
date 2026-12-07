// A small PDF 1.4 writer: text in the standard Helvetica fonts, straight lines and grey
// text, enough for an A4 invoice. The standard fonts need no embedding, so the file is
// plain ASCII and needs no dependency. Text is written in WinAnsiEncoding (Latin-1 plus
// €, dashes and quotes); other characters become "?".

export type PdfFont = "regular" | "bold";

export type PdfText = {
  kind: "text";
  x: number;
  y: number;
  text: string;
  size: number;
  font?: PdfFont;
  align?: "left" | "right";
  grey?: boolean;
};

export type PdfLine = {
  kind: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width?: number;
};

export type PdfPage = Array<PdfText | PdfLine>;

/** A4 in PDF points (1/72 inch). */
export const A4 = { width: 595.28, height: 841.89 } as const;

// WinAnsiEncoding bytes 0x80-0x9F that differ from Latin-1.
const WIN_ANSI_EXTRA: Record<string, number> = {
  "€": 0x80,
  "‚": 0x82,
  "„": 0x84,
  "…": 0x85,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  "™": 0x99,
  "−": 0x2d, // minus sign -> hyphen-minus
};

/** The WinAnsi byte for each character of `text`; unknown characters become "?". */
export function winAnsiBytes(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text.normalize("NFC")) {
    const code = char.codePointAt(0) ?? 0x3f;
    if (char === "\t" || char === "\n" || char === "\r") bytes.push(0x20);
    else if (code >= 0x20 && code <= 0x7e) bytes.push(code);
    else if (code >= 0xa0 && code <= 0xff) bytes.push(code);
    else bytes.push(WIN_ANSI_EXTRA[char] ?? 0x3f);
  }
  return bytes;
}

/** A PDF literal string: ( ) \ escaped, everything outside printable ASCII as octal. */
export function pdfString(text: string): string {
  let out = "(";
  for (const byte of winAnsiBytes(text)) {
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c)
      out += `\\${String.fromCharCode(byte)}`;
    else if (byte < 0x20 || byte > 0x7e)
      out += `\\${byte.toString(8).padStart(3, "0")}`;
    else out += String.fromCharCode(byte);
  }
  return `${out})`;
}

// Helvetica advance widths (1/1000 em) for ASCII 32-126, from the standard AFM metrics.
// Helvetica-Bold is a little wider for letters; its digits, space and punctuation used in
// amounts have the same widths, so right-aligned amounts line up in both.
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584,
  584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500,
  500, 334, 260, 334, 584,
];
const BOLD_FACTOR = 1.06;

/** The width of `text` in points at `size`. */
export function textWidth(
  text: string,
  size: number,
  font: PdfFont = "regular",
): number {
  let units = 0;
  for (const byte of winAnsiBytes(text)) {
    const width = byte >= 0x20 && byte <= 0x7e ? HELVETICA[byte - 0x20] : 556;
    const isLetter =
      (byte >= 0x41 && byte <= 0x5a) || (byte >= 0x61 && byte <= 0x7a);
    units += font === "bold" && isLetter ? width * BOLD_FACTOR : width;
  }
  return (units * size) / 1000;
}

/** Splits `text` into lines no wider than `maxWidth`; words longer than a line are cut. */
export function wrapText(
  text: string,
  maxWidth: number,
  size: number,
  font: PdfFont = "regular",
): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (textWidth(candidate, size, font) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    let rest = word;
    while (textWidth(rest, size, font) > maxWidth) {
      let cut = rest.length - 1;
      while (cut > 1 && textWidth(rest.slice(0, cut), size, font) > maxWidth)
        cut--;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    current = rest;
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

const num = (value: number) => {
  const fixed = value.toFixed(2);
  return fixed.replace(/\.?0+$/, "") || "0";
};

function contentStream(page: PdfPage): string {
  const ops: string[] = [];
  for (const item of page) {
    if (item.kind === "line") {
      ops.push(
        `${num(item.width ?? 0.5)} w ${num(item.x1)} ${num(item.y1)} m ${num(item.x2)} ${num(item.y2)} l S`,
      );
      continue;
    }
    const font = item.font ?? "regular";
    const x =
      item.align === "right"
        ? item.x - textWidth(item.text, item.size, font)
        : item.x;
    ops.push(
      [
        "BT",
        item.grey ? "0.4 g" : "0 g",
        `/${font === "bold" ? "F2" : "F1"} ${num(item.size)} Tf`,
        `${num(x)} ${num(item.y)} Td`,
        `${pdfString(item.text)} Tj`,
        "ET",
      ].join(" "),
    );
  }
  return ops.join("\n");
}

/** Builds the PDF file. `title` goes into the document information. */
export function buildPdf(
  pages: PdfPage[],
  title: string,
): Uint8Array<ArrayBuffer> {
  const objects: string[] = [];
  const pageIds: number[] = [];
  // 1 catalog, 2 page tree, 3 and 4 fonts, 5 info; then a page and its content per page.
  pages.forEach((page, index) => {
    const pageId = 6 + index * 2;
    const content = contentStream(page);
    pageIds.push(pageId);
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId + 1} 0 R >>`;
    objects[pageId + 1] =
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] ` +
    `/Count ${pageIds.length} >>`;
  objects[3] =
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] =
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  objects[5] = `<< /Title ${pdfString(title)} /Producer (Shop Accounting) >>`;

  let file = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = file.length;
    file += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = file.length;
  file += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++)
    file += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  file +=
    `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 5 0 R >>\n` +
    `startxref\n${xref}\n%%EOF\n`;
  // Every character above is ASCII, so string offsets are byte offsets.
  return new TextEncoder().encode(file);
}
