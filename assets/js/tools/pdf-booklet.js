import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, download, field, select, stack, stats } from '../ui.js';

const SHEETS = { a4: [841.89, 595.28], letter: [792, 612] }; // Landscape 2-up

export default {
  mount(root, ctx) {
    let pdf = null;
    const paperSel = select([['a4', 'A4 landscape (folds to A5)'], ['letter', 'Letter landscape (folds to Half Letter)']], 'a4');
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const makeBtn = button('Build booklet PDF', makeBooklet, { variant: 'primary', icon: 'download' });
    makeBtn.disabled = true;

    async function load(file) {
      if (!file) return;
      try {
        pdf = await openPdf(file);
        const totalSlots = Math.ceil(pdf.pageCount / 4) * 4;
        const blanks = totalSlots - pdf.pageCount;
        statSlot.replaceChildren(stats([
          ['Source pages', String(pdf.pageCount)],
          ['Booklet sheets', String(totalSlots / 2)],
          ['Trailing blanks added', String(blanks)],
        ]));
        buildEnable(true);
        status.textContent = `Ready to impose ${pdf.pageCount} pages into saddle-stitch spreads. Print double-sided, flip on short edge.`;
        status.className = 'tool-status';
      } catch (err) {
        buildEnable(false);
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }
    const buildEnable = (on) => { makeBtn.disabled = !on; };

    async function makeBooklet() {
      if (!pdf) return;
      await busy(makeBtn, async () => {
        const PDFLib = await getPdfLib();
        const srcDoc = await PDFLib.PDFDocument.load(await pdf.file.arrayBuffer(), { ignoreEncryption: true });
        const outDoc = await PDFLib.PDFDocument.create();
        const embedded = await outDoc.embedPages(srcDoc.getPages());

        const total = Math.max(4, Math.ceil(embedded.length / 4) * 4);
        const [sw, sh] = SHEETS[paperSel.value] || SHEETS.a4;
        const halfW = sw / 2;

        // Saddle-stitch imposition order for spreads:
        // Front of sheet k: [N - 2k, 2k + 1]; Back of sheet k: [2k + 2, N - 2k - 1] (1-based)
        const spreads = [];
        for (let i = 0; i < total / 4; i += 1) {
          spreads.push([total - 2 * i - 1, 2 * i]);
          spreads.push([2 * i + 1, total - 2 * i - 2]);
        }

        const drawSlot = (page, idx, xOffset) => {
          if (idx >= embedded.length) return;
          const emb = embedded[idx];
          const scale = Math.min(halfW / emb.width, sh / emb.height);
          const dw = emb.width * scale;
          const dh = emb.height * scale;
          page.drawPage(emb, {
            x: xOffset + (halfW - dw) / 2,
            y: (sh - dh) / 2,
            width: dw,
            height: dh,
          });
        };

        for (const [leftIdx, rightIdx] of spreads) {
          const sheet = outDoc.addPage([sw, sh]);
          drawSlot(sheet, leftIdx, 0);
          drawSlot(sheet, rightIdx, halfW);
        }

        download(await pdfBlob(outDoc), pdfName(pdf.name, 'booklet'));
        status.textContent = `Built ${spreads.length}-spread booklet PDF. Print 2-sided, flip on short edge.`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = pdfDrop(([f]) => load(f), { multiple: false, label: 'Drop a PDF to impose as a printable booklet' });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Booklet sheet'), field('Paper size', paperSel)),
      el('div', { class: 'toolbar' }, makeBtn),
      status,
      statSlot,
    ));
    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
