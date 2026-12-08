import { el } from '../lib/dom.js';
import { pdfSafe } from '../lib/batch36-docs.js';
import { getPdfLib, openPdf, pdfBlob, pdfName } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, download, field, numberInput, select, stack, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    const hLeft = textInput('{file}', { placeholder: 'Header left', 'aria-label': 'Header left' });
    const hCenter = textInput('', { placeholder: 'Header center', 'aria-label': 'Header center' });
    const hRight = textInput('{date}', { placeholder: 'Header right', 'aria-label': 'Header right' });
    const fLeft = textInput('Confidential', { placeholder: 'Footer left', 'aria-label': 'Footer left' });
    const fCenter = textInput('', { placeholder: 'Footer center', 'aria-label': 'Footer center' });
    const fRight = textInput('Page {page} of {pages}', { placeholder: 'Footer right', 'aria-label': 'Footer right' });

    const fontIn = numberInput(9, { min: 6, max: 20, step: 0.5 });
    const marginIn = numberInput(24, { min: 8, max: 72, step: 2 });
    const skipFirstSel = select([['no', 'Apply to every page'], ['yes', 'Skip page 1 (cover)']], 'no');

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const saveBtn = button('Apply and download PDF', applyHF, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    async function load(file) {
      if (!file) return;
      try {
        pdf = await openPdf(file);
        saveBtn.disabled = false;
        status.textContent = `${file.name} (${pdf.pageCount} pages). Tokens: {page}, {pages}, {date}, {file}.`;
        status.className = 'tool-status';
      } catch (err) {
        saveBtn.disabled = true;
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    async function applyHF() {
      if (!pdf) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const doc = await PDFLib.PDFDocument.load(await pdf.file.arrayBuffer(), { ignoreEncryption: true });
        const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
        const pages = doc.getPages();
        const size = Math.max(6, Math.min(20, Number(fontIn.value) || 9));
        const margin = Math.max(8, Math.min(72, Number(marginIn.value) || 24));
        const dateStr = new Date().toISOString().slice(0, 10);
        const startIdx = skipFirstSel.value === 'yes' ? 1 : 0;

        const sub = (tpl, pageNum) => pdfSafe(
          String(tpl || '')
            .replaceAll('{page}', String(pageNum))
            .replaceAll('{pages}', String(pages.length))
            .replaceAll('{date}', dateStr)
            .replaceAll('{file}', pdf.name),
        );

        for (let i = startIdx; i < pages.length; i += 1) {
          const page = pages[i];
          const { width, height } = page.getSize();
          const num = i + 1;
          const color = PDFLib.rgb(0.25, 0.25, 0.28);

          const drawAt = (txt, y, align) => {
            if (!txt.trim()) return;
            const tw = font.widthOfTextAtSize(txt, size);
            let x = margin;
            if (align === 'center') x = (width - tw) / 2;
            else if (align === 'right') x = Math.max(margin, width - margin - tw);
            page.drawText(txt, { x, y, size, font, color });
          };

          const topY = Math.max(margin, height - margin - size * 0.4);
          const botY = margin;
          drawAt(sub(hLeft.value, num), topY, 'left');
          drawAt(sub(hCenter.value, num), topY, 'center');
          drawAt(sub(hRight.value, num), topY, 'right');
          drawAt(sub(fLeft.value, num), botY, 'left');
          drawAt(sub(fCenter.value, num), botY, 'center');
          drawAt(sub(fRight.value, num), botY, 'right');
        }

        download(await pdfBlob(doc), pdfName(pdf.name, 'headers-footers'));
        status.textContent = `Stamped headers and footers on ${Math.max(0, pages.length - startIdx)} pages.`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = pdfDrop(([f]) => load(f), { multiple: false, label: 'Drop a PDF to stamp headers and footers' });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Header & Footer slots'),
        el('div', { class: 'grid-3' }, field('Header left', hLeft), field('Header center', hCenter), field('Header right', hRight)),
        el('div', { class: 'grid-3' }, field('Footer left', fLeft), field('Footer center', fCenter), field('Footer right', fRight)),
        el('div', { class: 'grid-3' }, field('Font size (pt)', fontIn), field('Edge inset (pt)', marginIn), field('Cover page', skipFirstSel))),
      el('div', { class: 'toolbar' }, saveBtn),
      status,
    ));

    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
