import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, busy, download, notice, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    let deltas = [];
    const thumbs = new Map();
    let stopped = false;

    const info = el('p', { class: 'muted' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const grid = el('div', { class: 'thumb-grid' });
    const saveBtn = button('Download rotated PDF', save, { variant: 'primary', icon: 'download' });

    const rotateAll = (deg) => {
      deltas = deltas.map((d) => (d + deg + 360) % 360);
      paint();
    };

    const work = stack(
      info,
      el('div', { class: 'toolbar' },
        button('Rotate all 90° left', () => rotateAll(-90), { size: 'sm', icon: 'rotate' }),
        button('Rotate all 90° right', () => rotateAll(90), { size: 'sm', icon: 'rotate' }),
        button('Rotate all 180°', () => rotateAll(180), { size: 'sm' }),
        button('Reset', () => { deltas = deltas.map(() => 0); paint(); }, { size: 'sm', icon: 'refresh' })),
      grid,
      status,
      el('div', { class: 'toolbar' }, saveBtn),
    );
    work.hidden = true;

    function paint() {
      const changed = deltas.filter((d) => d !== 0).length;
      saveBtn.disabled = !pdf || changed === 0;
      status.textContent = changed
        ? `${changed} ${changed === 1 ? 'page' : 'pages'} rotated.`
        : 'Rotate one or more pages above to save a new copy.';

      grid.replaceChildren(...deltas.map((delta, index) => {
        const stage = el('div', { class: 'thumb-card__stage' });
        const canvas = thumbs.get(index + 1);
        if (canvas) {
          canvas.style.transform = `rotate(${delta}deg)`;
          canvas.style.transition = 'transform 0.15s ease';
          canvas.style.maxWidth = delta === 90 || delta === 270 ? '75%' : '100%';
          canvas.style.maxHeight = delta === 90 || delta === 270 ? '75%' : '100%';
          stage.append(canvas);
        } else {
          stage.append(el('span', { class: 'muted' }, `Page ${index + 1}`));
        }

        return el('div', { class: 'thumb-card' },
          stage,
          el('span', null, `Page ${index + 1}${delta ? ` (+${delta}°)` : ''}`),
          el('div', { class: 'thumb-card__actions' },
            button('−90°', () => {
              deltas[index] = (deltas[index] + 270) % 360;
              paint();
            }, { size: 'sm', 'aria-label': `Rotate page ${index + 1} 90 degrees left` }),
            button('+90°', () => {
              deltas[index] = (deltas[index] + 90) % 360;
              paint();
            }, { size: 'sm', 'aria-label': `Rotate page ${index + 1} 90 degrees right` })));
      }));
    }

    async function load(file) {
      stopped = true;
      pdf?.viewer.destroy();
      pdf = null;
      deltas = [];
      thumbs.clear();
      work.hidden = false;
      grid.replaceChildren(el('p', { class: 'busy' }, el('span', { class: 'spinner' }), `Opening ${file.name}…`));
      saveBtn.disabled = true;
      try {
        pdf = await openPdf(file);
      } catch (err) {
        grid.replaceChildren(notice(err.message, 'error'));
        return;
      }
      stopped = false;
      deltas = Array(pdf.pageCount).fill(0);
      info.textContent = `${pdf.name} · ${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}.`;
      paint();

      for (let pageNumber = 1; pageNumber <= pdf.pageCount && !stopped; pageNumber += 1) {
        try {
          const canvas = await renderPage(pdf, pageNumber, { maxWidth: 180 });
          canvas.style.removeProperty('width');
          canvas.style.removeProperty('height');
          thumbs.set(pageNumber, canvas);
          paint();
        } catch {
          // Leave text fallback if thumbnail rendering fails.
        }
      }
    }

    async function save() {
      if (!pdf || deltas.every((d) => d === 0)) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const bytes = new Uint8Array(await pdf.file.arrayBuffer());
        const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        doc.getPages().forEach((page, index) => {
          if (!deltas[index]) return;
          const next = (page.getRotation().angle + deltas[index] + 360) % 360;
          page.setRotation(PDFLib.degrees(next));
        });
        download(await pdfBlob(doc), pdfName(pdf.name, 'rotated'));
      });
    }

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to rotate pages' });
    root.append(stack(drop.el, work));
    ctx.onCleanup(() => {
      stopped = true;
      pdf?.viewer.destroy();
    });
    if (ctx.files.length) load(ctx.files[0]);
  },
};
