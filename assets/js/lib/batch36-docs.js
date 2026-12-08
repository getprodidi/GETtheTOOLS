// Shared pieces for the business documents in batch 36: money and date formatting, draft files and
// a small A4 writer that turns the same values the screen shows into a downloadable PDF.
import { getPdfLib } from './pdf.js';
import { formatDate } from './time.js';

export const DOC_CURRENCIES = [
  ['$', '$ (USD)'],
  ['€', '€ (EUR)'],
  ['£', '£ (GBP)'],
  ['¥', '¥ (JPY)'],
  ['Rp ', 'Rp (IDR)'],
  ['CHF ', 'CHF'],
];

/** A formatter for one currency symbol, with two decimals and thousands separators. */
export const money = (symbol) => (value) => {
  const number = Number(value);
  const safe = Number.isFinite(number) ? number : 0;
  return `${symbol}${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const isoToday = () => formatDate(new Date());

/** Adds days to a YYYY-MM-DD value without leaving the local calendar. */
export function isoAddDays(value, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  const date = match ? new Date(+match[1], +match[2] - 1, +match[3]) : new Date();
  date.setDate(date.getDate() + days);
  return formatDate(date);
}

/** "5 Dec 2026" for a YYYY-MM-DD value, or the raw text when it is not a date. */
export function longDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  if (!match) return String(value ?? '');
  return new Date(+match[1], +match[2] - 1, +match[3])
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const PAGE = [595.28, 841.89];
const MARGIN = 48;
const INK = [0.04, 0.04, 0.04];
const GREY = [0.42, 0.42, 0.42];
const HAIRLINE = [0.84, 0.84, 0.84];

// The standard PDF fonts only encode WinAnsi. Everything else becomes a question mark, and the
// printable sheet keeps the original characters.
const WINANSI_EXTRA = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152,
  0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a,
  0x0153, 0x017e, 0x0178,
]);

export function pdfSafe(text) {
  let out = '';
  for (const char of String(text ?? '')) {
    const code = char.codePointAt(0);
    if (code === 9 || code === 10 || code === 13) out += ' ';
    else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WINANSI_EXTRA.has(code)) out += char;
    else out += '?';
  }
  return out;
}

/** Splits text into lines that fit `width`, hard-breaking words that are wider than the column. */
function wrapLines(text, font, size, width, maxLines = Infinity) {
  const lines = [];
  for (const paragraph of String(text ?? '').split(/\r?\n/)) {
    const words = paragraph.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = '';
    for (let word of words) {
      while (font.widthOfTextAtSize(pdfSafe(word), size) > width) {
        let cut = word.length;
        while (cut > 1 && font.widthOfTextAtSize(pdfSafe(word.slice(0, cut)), size) > width) cut -= 1;
        if (line) {
          lines.push(line);
          line = '';
        }
        lines.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      if (!word) continue;
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(pdfSafe(candidate), size) <= width) line = candidate;
      else {
        if (line) lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    const last = kept[maxLines - 1];
    if (font.widthOfTextAtSize(pdfSafe(`${last}...`), size) <= width) kept[maxLines - 1] = `${last}...`;
    return kept;
  }
  return lines;
}

const value = (entry) => String(entry ?? '');

/**
 * Draws an A4 document with pdf-lib and returns { blob, filename }.
 *
 * title, subtitle, meta: [[label, value], ...], parties: [{ label, lines: [...] }, ...],
 * table: { headers, widths (fractions), aligns, rows }, totals: [[label, value], ...],
 * notes and footer are plain text.
 */
export async function documentPdf({
  title, subtitle = '', meta = [], parties = [], table = null, totals = [], notes = '', notesTitle = 'Notes',
  footer = '', filename = 'document.pdf',
}) {
  const PDFLib = await getPdfLib();
  const doc = await PDFLib.PDFDocument.create();
  const regular = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const bold = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
  const tone = (rgb) => PDFLib.rgb(...rgb);
  const contentW = PAGE[0] - MARGIN * 2;

  const pages = [];
  let page = null;
  let y = 0;

  const startPage = () => {
    page = doc.addPage(PAGE);
    pages.push(page);
    y = PAGE[1] - MARGIN;
  };

  const rule = (x1, x2, at, thickness = 0.6, rgb = HAIRLINE) => (
    page.drawLine({ start: { x: x1, y: at }, end: { x: x2, y: at }, thickness, color: tone(rgb) })
  );

  const text = (str, x, baseline, { size = 9.5, font = regular, rgb = INK } = {}) => (
    page.drawText(pdfSafe(str), { x, y: baseline, size, font, color: tone(rgb) })
  );

  const room = (height) => {
    if (y - height < MARGIN + 26) startPage();
  };

  startPage();

  text(title, MARGIN, y - 20, { size: 22, font: bold });
  if (subtitle) text(subtitle, MARGIN, y - 36, { size: 9.5, rgb: GREY });
  y -= 52;
  rule(MARGIN, PAGE[0] - MARGIN, y, 1, INK);
  y -= 22;

  if (meta.length) {
    const colW = contentW / 2;
    for (let index = 0; index < meta.length; index += 2) {
      room(34);
      const rowY = y;
      [meta[index], meta[index + 1]].forEach((entry, slot) => {
        if (!entry) return;
        const x = MARGIN + slot * colW;
        text(value(entry[0]).toUpperCase(), x, rowY - 7, { size: 7.5, font: bold, rgb: GREY });
        text(value(entry[1]), x, rowY - 20, { size: 9.5 });
      });
      y -= 32;
    }
    y -= 6;
  }

  if (parties.length) {
    room(70);
    const colW = contentW / 2;
    let lowest = y;
    parties.slice(0, 2).forEach((party, slot) => {
      const x = MARGIN + slot * colW;
      let py = y;
      text(value(party.label).toUpperCase(), x, py - 7, { size: 7.5, font: bold, rgb: GREY });
      py -= 18;
      for (const lineText of wrapLines((party.lines ?? []).join('\n'), regular, 9.5, colW - 16, 8)) {
        text(lineText, x, py, { size: 9.5 });
        py -= 12.5;
      }
      lowest = Math.min(lowest, py);
    });
    y = lowest - 14;
  }

  if (table && table.rows?.length) {
    const cols = table.widths.map((fraction) => fraction * contentW);
    const aligns = table.aligns ?? [];
    const pad = 4;

    const drawHead = () => {
      room(32);
      let x = MARGIN;
      table.headers.forEach((header, index) => {
        const label = value(header);
        const width = cols[index] - pad * 2;
        const shown = wrapLines(label, bold, 8.5, width, 1)[0] ?? '';
        const tx = aligns[index] === 'right'
          ? x + cols[index] - pad - bold.widthOfTextAtSize(pdfSafe(shown), 8.5)
          : x + pad;
        text(shown, tx, y - 11, { size: 8.5, font: bold, rgb: GREY });
        x += cols[index];
      });
      y -= 17;
      rule(MARGIN, PAGE[0] - MARGIN, y, 0.8, INK);
      y -= 7;
    };

    drawHead();
    for (const row of table.rows) {
      const wrapped = row.map((cell, index) => wrapLines(value(cell), regular, 9.5, cols[index] - pad * 2, 3));
      const lineCount = Math.max(1, ...wrapped.map((lines) => lines.length));
      const height = lineCount * 12 + 8;
      if (y - height < MARGIN + 30) {
        startPage();
        drawHead();
      }
      let x = MARGIN;
      wrapped.forEach((lines, index) => {
        lines.forEach((lineText, lineIndex) => {
          const tx = aligns[index] === 'right'
            ? x + cols[index] - pad - regular.widthOfTextAtSize(pdfSafe(lineText), 9.5)
            : x + pad;
          text(lineText, tx, y - 12 - lineIndex * 12, { size: 9.5 });
        });
        x += cols[index];
      });
      y -= height;
      rule(MARGIN, PAGE[0] - MARGIN, y, 0.4, HAIRLINE);
      y -= 3;
    }
  }

  if (totals.length) {
    const boxW = 220;
    const height = totals.length * 15 + 10;
    if (y - height < MARGIN + 34) startPage();
    let ty = y - 6;
    totals.forEach(([label, amount], index) => {
      const last = index === totals.length - 1;
      const size = last ? 10.5 : 9.5;
      const font = last ? bold : regular;
      text(label, PAGE[0] - MARGIN - boxW, ty, { size, font });
      const width = font.widthOfTextAtSize(pdfSafe(amount), size);
      text(amount, PAGE[0] - MARGIN - width, ty, { size, font });
      ty -= 15;
    });
    y = ty - 6;
  }

  if (notes.trim()) {
    const lines = wrapLines(notes, regular, 9, contentW, 14);
    room(20 + lines.length * 12);
    text(notesTitle.toUpperCase(), MARGIN, y - 7, { size: 7.5, font: bold, rgb: GREY });
    y -= 20;
    for (const lineText of lines) {
      text(lineText, MARGIN, y, { size: 9, rgb: GREY });
      y -= 12;
    }
  }

  const footerLine = wrapLines(footer, regular, 8, contentW - 90, 1)[0] ?? '';
  pages.forEach((added, index) => {
    const label = `Page ${index + 1} of ${pages.length}`;
    const width = regular.widthOfTextAtSize(label, 8);
    added.drawText(label, { x: PAGE[0] - MARGIN - width, y: MARGIN - 18, size: 8, font: regular, color: tone(GREY) });
    if (footerLine) {
      added.drawText(pdfSafe(footerLine), { x: MARGIN, y: MARGIN - 18, size: 8, font: regular, color: tone(GREY) });
    }
  });

  return { blob: new Blob([await doc.save()], { type: 'application/pdf' }), filename };
}
