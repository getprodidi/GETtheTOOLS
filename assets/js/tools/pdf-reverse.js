import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, download, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    const preview = el('div', { class: 'frame-grid' });
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const saveBtn = button('Reverse and download PDF', reversePdf, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    async function load(file) {
      if (!file) return;
      status.textContent = 'Opening PDF...';
      status.className = 'tool-status';
      try {
        pdf = await openPdf(file);
        statSlot.replaceChildren(stats([
          ['File', file.name],
          ['Pages', String(pdf.pageCount)],
          ['Size', formatBytes(file.size)],
          ['New order', `${pdf.pageCount} down to 1`],
        ]));
        preview.replaceChildren();
        const order = [pdf.pageCount, ...(pdf.pageCount > 1 ? [1] : [])];
        for (const p of order) {
          const canvas = await renderPage(pdf, p, { maxWidth: 160 });
          preview.append(el('div', { class: 'frame-card' },
            canvas,
            el('div', { class: 'frame-card__foot' }, el('span', { class: 'muted' }, p === pdf.pageCount ? `New first (was p.${p})` : `New last (was p.1)`))));
        }
        saveBtn.disabled = false;
        status.textContent = pdf.pageCount < 2 ? 'This document has only 1 page.' : `Ready to reverse ${pdf.pageCount} pages.`;
        status.className = 'tool-status';
      } catch (err) {
        saveBtn.disabled = true;
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    async function reversePdf() {
      if (!pdf) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const fresh = await PDFLib.PDFDocument.load(await pdf.file.arrayBuffer(), { ignoreEncryption: true });
        const out = await PDFLib.PDFDocument.create();
        const indices = [];
        for (let i = fresh.getPageCount() - 1; i >= 0; i -= 1) indices.push(i);
        const copied = await out.copyPages(fresh, indices);
        copied.forEach((p) => out.addPage(p));
        const blob = await pdfBlob(out);
        download(blob, pdfName(pdf.name, 'reversed'));
        status.textContent = `Saved ${indices.length} pages in reverse order.`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = pdfDrop(([f]) => load(f), { multiple: false, label: 'Drop a PDF to reverse its page order' });
    root.append(stack(drop.el, el('div', { class: 'toolbar' }, saveBtn), status, statSlot, preview));

    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
