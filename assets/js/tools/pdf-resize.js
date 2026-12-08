import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, checkbox, download, field, select, stack } from '../ui.js';

const SIZES = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  a3: [841.89, 1190.55],
  a5: [419.53, 595.28],
  legal: [612, 1008],
};

export default {
  mount(root, ctx) {
    let pdf = null;
    const sizeSel = select([
      ['a4', 'A4 (210 × 297 mm)'],
      ['letter', 'Letter (8.5 × 11 in)'],
      ['a3', 'A3 (297 × 420 mm)'],
      ['a5', 'A5 (148 × 210 mm)'],
      ['legal', 'Legal (8.5 × 14 in)'],
    ], 'a4');
    const orientSel = select([
      ['auto', 'Match each page orientation'],
      ['portrait', 'Force portrait'],
      ['landscape', 'Force landscape'],
    ], 'auto');
    const keepMargin = checkbox('Keep 18pt safety inset margin around scaled content', false, () => {});

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const resizeBtn = button('Resize and download PDF', resizePdf, { variant: 'primary', icon: 'download' });
    resizeBtn.disabled = true;

    async function load(file) {
      if (!file) return;
      try {
        pdf = await openPdf(file);
        resizeBtn.disabled = false;
        status.textContent = `${file.name} (${pdf.pageCount} pages) ready to resize.`;
        status.className = 'tool-status';
      } catch (err) {
        resizeBtn.disabled = true;
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    async function resizePdf() {
      if (!pdf) return;
      await busy(resizeBtn, async () => {
        const PDFLib = await getPdfLib();
        const srcDoc = await PDFLib.PDFDocument.load(await pdf.file.arrayBuffer(), { ignoreEncryption: true });
        const outDoc = await PDFLib.PDFDocument.create();
        const embedded = await outDoc.embedPages(srcDoc.getPages());
        const [baseW, baseH] = SIZES[sizeSel.value] || SIZES.a4;
        const pad = keepMargin.checked ? 18 : 0;

        for (const emb of embedded) {
          const isSrcLandscape = emb.width > emb.height;
          const useLandscape = orientSel.value === 'landscape' || (orientSel.value === 'auto' && isSrcLandscape);
          const pw = useLandscape ? Math.max(baseW, baseH) : Math.min(baseW, baseH);
          const ph = useLandscape ? Math.min(baseW, baseH) : Math.max(baseW, baseH);
          const page = outDoc.addPage([pw, ph]);

          const scale = Math.min((pw - pad * 2) / emb.width, (ph - pad * 2) / emb.height);
          const dw = emb.width * scale;
          const dh = emb.height * scale;
          page.drawPage(emb, {
            x: (pw - dw) / 2,
            y: (ph - dh) / 2,
            width: dw,
            height: dh,
          });
        }

        download(await pdfBlob(outDoc), pdfName(pdf.name, sizeSel.value));
        status.textContent = `Resized ${embedded.length} pages to ${sizeSel.value.toUpperCase()}.`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = pdfDrop(([f]) => load(f), { multiple: false, label: 'Drop a PDF to scale all pages to a standard size' });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Target paper'),
        el('div', { class: 'grid-2' }, field('Paper standard', sizeSel), field('Orientation', orientSel)),
        keepMargin),
      el('div', { class: 'toolbar' }, resizeBtn),
      status,
    ));
    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
