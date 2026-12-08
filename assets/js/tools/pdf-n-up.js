import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, checkbox, download, field, select, stack } from '../ui.js';

const SHEETS = { a4: [595.28, 841.89], letter: [612, 792] };
const GRIDS = {
  '2': [1, 2],
  '4': [2, 2],
  '6': [2, 3],
  '9': [3, 3],
  '16': [4, 4],
};

export default {
  mount(root, ctx) {
    let pdf = null;
    const perSheetSel = select([
      ['2', '2 pages per sheet (1 × 2)'],
      ['4', '4 pages per sheet (2 × 2)'],
      ['6', '6 pages per sheet (2 × 3)'],
      ['9', '9 pages per sheet (3 × 3)'],
      ['16', '16 pages per sheet (4 × 4)'],
    ], '4');
    const paperSel = select([['a4', 'A4'], ['letter', 'Letter']], 'a4');
    const orientSel = select([['portrait', 'Portrait sheet'], ['landscape', 'Landscape sheet']], 'landscape');
    const borderCheck = checkbox('Draw thin border around each cell', true, () => {});

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const buildBtn = button('Create N-up PDF', makeNup, { variant: 'primary', icon: 'download' });
    buildBtn.disabled = true;

    async function load(file) {
      if (!file) return;
      try {
        pdf = await openPdf(file);
        buildBtn.disabled = false;
        status.textContent = `${file.name} (${pdf.pageCount} pages).`;
        status.className = 'tool-status';
      } catch (err) {
        buildBtn.disabled = true;
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    async function makeNup() {
      if (!pdf) return;
      await busy(buildBtn, async () => {
        const PDFLib = await getPdfLib();
        const srcDoc = await PDFLib.PDFDocument.load(await pdf.file.arrayBuffer(), { ignoreEncryption: true });
        const outDoc = await PDFLib.PDFDocument.create();
        const embedded = await outDoc.embedPages(srcDoc.getPages());

        const perSheet = Number(perSheetSel.value);
        const [cols, rows] = GRIDS[perSheetSel.value] || [2, 2];
        const [baseW, baseH] = SHEETS[paperSel.value] || SHEETS.a4;
        const sw = orientSel.value === 'landscape' ? baseH : baseW;
        const sh = orientSel.value === 'landscape' ? baseW : baseH;
        const margin = 20;
        const gutter = 10;
        const cellW = (sw - margin * 2 - gutter * (cols - 1)) / cols;
        const cellH = (sh - margin * 2 - gutter * (rows - 1)) / rows;

        for (let i = 0; i < embedded.length; i += perSheet) {
          const sheet = outDoc.addPage([sw, sh]);
          for (let j = 0; j < perSheet && i + j < embedded.length; j += 1) {
            const emb = embedded[i + j];
            const col = j % cols;
            const row = Math.floor(j / cols);
            const cellX = margin + col * (cellW + gutter);
            const cellY = sh - margin - (row + 1) * cellH - row * gutter;

            const scale = Math.min(cellW / emb.width, cellH / emb.height);
            const dw = emb.width * scale;
            const dh = emb.height * scale;
            const dx = cellX + (cellW - dw) / 2;
            const dy = cellY + (cellH - dh) / 2;

            sheet.drawPage(emb, { x: dx, y: dy, width: dw, height: dh });
            if (borderCheck.checked) {
              sheet.drawRectangle({ x: dx, y: dy, width: dw, height: dh, borderColor: PDFLib.rgb(0.75, 0.75, 0.75), borderWidth: 0.5 });
            }
          }
        }

        download(await pdfBlob(outDoc), pdfName(pdf.name, `${perSheet}up`));
        status.textContent = `Imposed ${embedded.length} pages onto ${outDoc.getPageCount()} sheets.`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = pdfDrop(([f]) => load(f), { multiple: false, label: 'Drop a PDF for multi-page N-up layout' });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Sheet layout'),
        el('div', { class: 'grid-3' }, field('Pages per sheet', perSheetSel), field('Paper size', paperSel), field('Orientation', orientSel)),
        borderCheck),
      el('div', { class: 'toolbar' }, buildBtn),
      status,
    ));
    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
