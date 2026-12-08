import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, busy, download, notice, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    let order = [];
    const thumbs = new Map();
    let stopped = false;
    let dragFrom = null;

    const info = el('p', { class: 'muted' });
    const grid = el('div', { class: 'thumb-grid' });
    const saveBtn = button('Download reordered PDF', save, { variant: 'primary', icon: 'download' });
    const work = stack(
      info,
      el('div', { class: 'toolbar' },
        button('Reverse order', () => { order.reverse(); paint(); }, { size: 'sm', icon: 'swap' }),
        button('Reset order', () => {
          if (!pdf) return;
          order = Array.from({ length: pdf.pageCount }, (_, i) => i + 1);
          paint();
        }, { size: 'sm', icon: 'refresh' })),
      grid,
      el('div', { class: 'toolbar' }, saveBtn),
    );
    work.hidden = true;

    const move = (index, delta) => {
      const target = index + delta;
      if (target < 0 || target >= order.length) return;
      const [item] = order.splice(index, 1);
      order.splice(target, 0, item);
      paint();
    };

    function paint() {
      saveBtn.disabled = !pdf || !order.length;
      grid.replaceChildren(...order.map((pageNumber, index) => {
        const stage = el('div', { class: 'thumb-card__stage' });
        const canvas = thumbs.get(pageNumber);
        if (canvas) stage.append(canvas);
        else stage.append(el('span', { class: 'muted' }, `Page ${pageNumber}`));

        return el('div', { class: 'thumb-card thumb-card--drag', draggable: true, 'data-index': String(index) },
          stage,
          el('span', null, `Page ${pageNumber} (pos ${index + 1})`),
          el('div', { class: 'thumb-card__actions' },
            button('', () => move(index, -1), {
              size: 'sm', icon: 'chevronLeft', title: 'Move earlier', 'aria-label': `Move page ${pageNumber} earlier`, disabled: index === 0,
            }),
            button('', () => move(index, 1), {
              size: 'sm', icon: 'chevronRight', title: 'Move later', 'aria-label': `Move page ${pageNumber} later`, disabled: index === order.length - 1,
            })));
      }));
    }

    grid.addEventListener('dragstart', (event) => {
      const card = event.target.closest('.thumb-card');
      if (!card) return;
      dragFrom = Number(card.dataset.index);
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', '');
    });
    grid.addEventListener('dragover', (event) => {
      if (dragFrom === null) return;
      event.preventDefault();
      const over = event.target.closest('.thumb-card');
      [...grid.children].forEach((c) => c.classList.toggle('drop-target', c === over));
    });
    grid.addEventListener('drop', (event) => {
      event.preventDefault();
      [...grid.children].forEach((c) => c.classList.remove('drop-target'));
      const over = event.target.closest('.thumb-card');
      if (dragFrom === null || !over) {
        dragFrom = null;
        return;
      }
      const to = Number(over.dataset.index);
      if (to !== dragFrom && to >= 0 && to < order.length) {
        const [moved] = order.splice(dragFrom, 1);
        order.splice(to, 0, moved);
        paint();
      }
      dragFrom = null;
    });
    grid.addEventListener('dragend', () => {
      dragFrom = null;
      [...grid.children].forEach((c) => c.classList.remove('drop-target'));
    });

    async function load(file) {
      stopped = true;
      pdf?.viewer.destroy();
      pdf = null;
      order = [];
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
      order = Array.from({ length: pdf.pageCount }, (_, i) => i + 1);
      info.textContent = `${pdf.name} · ${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}. Drag cards or use the arrow buttons to change page order.`;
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
      if (!pdf || !order.length) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const out = await PDFLib.PDFDocument.create();
        const copied = await out.copyPages(pdf.reader, order.map((n) => n - 1));
        copied.forEach((page) => out.addPage(page));
        download(await pdfBlob(out), pdfName(pdf.name, 'reordered'));
      });
    }

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to reorder pages' });
    root.append(stack(drop.el, work));
    ctx.onCleanup(() => {
      stopped = true;
      pdf?.viewer.destroy();
    });
    if (ctx.files.length) load(ctx.files[0]);
  },
};
