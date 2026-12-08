import { el } from '../lib/dom.js';
import { pdfSafe } from '../lib/batch36-docs.js';
import { getPdfLib, pdfBlob } from '../lib/pdf.js';
import { busy, button, download, field, numberInput, openTextButton, select, stack, textarea } from '../ui.js';

const SAMPLE = `Project Proposal Summary

Overview
Everything produced here stays locally in memory inside your browser. Words wrap automatically across printable pages, preserving paragraph breaks and blank lines.

Key Deliverables
1. Complete client-side execution without network uploads
2. Crisp vector StandardFonts pagination
3. Clean margins ready for printing or archiving`;

const PAPERS = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
};

function wrapParagraphs(text, font, size, maxWidth) {
  const out = [];
  for (const para of String(text ?? '').replace(/\r\n/g, '\n').split('\n')) {
    const clean = pdfSafe(para);
    if (!clean.trim()) {
      out.push('');
      continue;
    }
    const words = clean.split(/\s+/).filter(Boolean);
    let line = '';
    for (let word of words) {
      while (font.widthOfTextAtSize(word, size) > maxWidth) {
        let cut = word.length;
        while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > maxWidth) cut -= 1;
        if (line) { out.push(line); line = ''; }
        out.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      if (!word) continue;
      const cand = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(cand, size) <= maxWidth) line = cand;
      else {
        if (line) out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

export default {
  mount(root, ctx) {
    const input = textarea({ value: ctx.text || SAMPLE, rows: 12, placeholder: 'Write or paste plain text to turn into a paginated PDF', 'aria-label': 'Source text' });
    const paperSel = select([['a4', 'A4 (210 × 297 mm)'], ['letter', 'Letter (8.5 × 11 in)'], ['legal', 'Legal (8.5 × 14 in)']], 'a4');
    const fontSel = select([['Helvetica', 'Sans (Helvetica)'], ['TimesRoman', 'Serif (Times Roman)'], ['Courier', 'Monospace (Courier)']], 'Helvetica');
    const sizeIn = numberInput(11, { min: 7, max: 24, step: 0.5 });
    const marginIn = numberInput(48, { min: 18, max: 96, step: 4 });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const makeBtn = button('Create and download PDF', createPdf, { variant: 'primary', icon: 'download' });

    async function createPdf() {
      if (!input.value.trim()) {
        status.textContent = 'Enter or open some text first.';
        status.className = 'tool-status is-error';
        return;
      }
      await busy(makeBtn, async () => {
        const PDFLib = await getPdfLib();
        const doc = await PDFLib.PDFDocument.create();
        const font = await doc.embedFont(PDFLib.StandardFonts[fontSel.value]);
        const [pw, ph] = PAPERS[paperSel.value] || PAPERS.a4;
        const size = Math.max(7, Math.min(24, Number(sizeIn.value) || 11));
        const margin = Math.max(18, Math.min(96, Number(marginIn.value) || 48));
        const lineHeight = size * 1.45;
        const lines = wrapParagraphs(input.value, font, size, pw - margin * 2);

        let page = doc.addPage([pw, ph]);
        let y = ph - margin - size;
        for (const line of lines) {
          if (y < margin) {
            page = doc.addPage([pw, ph]);
            y = ph - margin - size;
          }
          if (line) page.drawText(line, { x: margin, y, size, font, color: PDFLib.rgb(0.08, 0.08, 0.08) });
          y -= lineHeight;
        }

        const blob = await pdfBlob(doc);
        download(blob, 'document.pdf');
        status.textContent = `Built ${doc.getPageCount()}-page PDF (${lines.length} lines).`;
        status.className = 'tool-status is-ok';
      });
    }

    root.append(stack(
      field('Plain text content', input),
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Page layout'),
        el('div', { class: 'grid-2' }, field('Paper size', paperSel), field('Font family', fontSel)),
        el('div', { class: 'grid-2' }, field('Font size (pt)', sizeIn), field('Margins (pt)', marginIn))),
      el('div', { class: 'toolbar' },
        makeBtn,
        openTextButton((t) => { input.value = t; }, { accept: '.txt,.md,.log,.csv,text/*' }),
        button('Load example', () => { input.value = SAMPLE; }),
        button('Clear', () => { input.value = ''; })),
      status,
    ));

    if (ctx.files?.[0]) ctx.files[0].text().then((t) => { input.value = t; });
  },
};
