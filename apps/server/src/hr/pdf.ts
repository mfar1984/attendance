/**
 * A small PDF writer for text documents: A4, Helvetica, wrapped paragraphs, page numbers.
 *
 * Written here rather than taken from a package because what the offer letter needs is a few
 * paragraphs of text, and a dependency would mean a new install script on the server, a version
 * to approve in `allowScripts`, and code nobody here has read producing a document that goes to
 * a candidate. The format below is the plain PDF 1.4 object structure; every PDF reader opens it.
 *
 * Only the 14 standard fonts are used, so nothing is embedded. Text is encoded as WinAnsi
 * (Latin-1 for the letters Malay and English use); a character outside it is written as `?`
 * rather than dropped, so a gap in the letter is visible on screen and not only in print.
 */

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 56;
const MARGIN_TOP = 64;
const MARGIN_BOTTOM = 64;

/** Advance widths per 1000 units for ASCII 32–126, from the Adobe core font metrics. */
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556,
  556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334,
  260, 334, 584,
];
const HELVETICA_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611,
  556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389,
  280, 389, 584,
];

export interface PdfBlock {
  text: string;
  /** Points. 11 when unset. */
  size?: number;
  bold?: boolean;
  /** Space before the block, in points. */
  gap?: number;
  align?: 'left' | 'right' | 'center';
}

/** Replaces typographic characters with their WinAnsi-safe equivalents. */
export function toWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\n\x20-\x7E\u00A1-\u00FF]/g, '?');
}

function charWidth(code: number, bold: boolean): number {
  const table = bold ? HELVETICA_BOLD : HELVETICA;
  if (code >= 32 && code <= 126) return table[code - 32]!;
  return 556;
}

export function textWidth(text: string, size: number, bold = false): number {
  let units = 0;
  for (const char of text) units += charWidth(char.charCodeAt(0), bold);
  return (units * size) / 1000;
}

/** Breaks one paragraph into lines no wider than `width`. A word longer than a line is cut. */
export function wrap(text: string, width: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  for (const raw of text.split('\n')) {
    const words = raw.split(/\s+/).filter((word) => word.length > 0);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let line = '';
    for (let word of words) {
      while (textWidth(word, size, bold) > width) {
        // Cut an unbreakable run (a long link) at the last character that fits.
        let cut = word.length - 1;
        while (cut > 1 && textWidth(word.slice(0, cut), size, bold) > width) cut -= 1;
        if (line) {
          lines.push(line);
          line = '';
        }
        lines.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size, bold) <= width) {
        line = next;
      } else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function escapePdf(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

interface PlacedLine {
  text: string;
  x: number;
  y: number;
  size: number;
  bold: boolean;
}

/**
 * Lays the blocks out over as many A4 pages as they need and returns the file.
 *
 * `footer` is printed at the bottom of every page beside "n / total".
 */
export function renderPdf(blocks: PdfBlock[], options: { title: string; footer?: string }): Buffer {
  const usable = PAGE_WIDTH - MARGIN_X * 2;
  const pages: PlacedLine[][] = [[]];
  let y = PAGE_HEIGHT - MARGIN_TOP;

  for (const block of blocks) {
    const size = block.size ?? 11;
    const bold = block.bold === true;
    const leading = size * 1.4;
    y -= block.gap ?? 0;
    for (const line of wrap(toWinAnsi(block.text), usable, size, bold)) {
      if (y - leading < MARGIN_BOTTOM) {
        pages.push([]);
        y = PAGE_HEIGHT - MARGIN_TOP;
      }
      y -= leading;
      const width = textWidth(line, size, bold);
      const x =
        block.align === 'right'
          ? PAGE_WIDTH - MARGIN_X - width
          : block.align === 'center'
            ? (PAGE_WIDTH - width) / 2
            : MARGIN_X;
      pages[pages.length - 1]!.push({ text: line, x, y, size, bold });
    }
  }

  const total = pages.length;
  const footer = toWinAnsi(options.footer ?? '');
  const streams = pages.map((lines, index) => {
    const parts = lines
      .filter((line) => line.text.length > 0)
      .map(
        (line) =>
          `BT /${line.bold ? 'F2' : 'F1'} ${line.size.toFixed(1)} Tf ${line.x.toFixed(2)} ${line.y.toFixed(2)} Td (${escapePdf(line.text)}) Tj ET`,
      );
    const pageLabel = `${String(index + 1)} / ${String(total)}`;
    parts.push(
      `0.6 0.6 0.6 rg BT /F1 8.0 Tf ${MARGIN_X.toFixed(2)} 36.00 Td (${escapePdf(footer)}) Tj ET`,
      `BT /F1 8.0 Tf ${(PAGE_WIDTH - MARGIN_X - textWidth(pageLabel, 8)).toFixed(2)} 36.00 Td (${pageLabel}) Tj ET`,
    );
    return parts.join('\n');
  });

  // Objects: 1 catalog, 2 page tree, 3 regular font, 4 bold font, 5 info, then page + content pairs.
  const objects: string[] = [];
  const pageIds = pages.map((_page, index) => 6 + index * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${String(id)} 0 R`).join(' ')}] /Count ${String(total)} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  objects[5] = `<< /Title (${escapePdf(toWinAnsi(options.title))}) /Producer (Sistem Kehadiran) >>`;
  streams.forEach((stream, index) => {
    const pageId = pageIds[index]!;
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH.toFixed(2)} ${PAGE_HEIGHT.toFixed(2)}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${String(pageId + 1)} 0 R >>`;
    objects[pageId + 1] = `<< /Length ${String(Buffer.byteLength(stream, 'latin1'))} >>\nstream\n${stream}\nendstream`;
  });

  let body = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = Buffer.byteLength(body, 'latin1');
    body += `${String(id)} 0 obj\n${objects[id]!}\nendobj\n`;
  }
  const xref = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${String(objects.length)}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) body += `${String(offsets[id]!).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${String(objects.length)} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}
