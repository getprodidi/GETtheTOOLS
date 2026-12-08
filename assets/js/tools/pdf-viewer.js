import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { openPdf, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, field, numberInput, select, stack, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    let currentPage = 1;
    let scale = 1.25;

    const prevBtn = button('Previous', () => goPage(currentPage - 1), { size: 'sm' });
    const nextBtn = button('Next', () => goPage(currentPage + 1), { size: 'sm' });
    const pageIn = numberInput(1, { min: 1, max: 1, step: 1, onInput: () => goPage(Number(pageIn.value) || 1) });
    const zoomSel = select([['0.75', '75%'], ['1', '100%'], ['1.25', '125%'], ['1.5', '150%'], ['2', '200%']], '1.25', () => {
      scale = Number(zoomSel.value) || 1.25;
      drawCurrent();
    });
    const presentBtn = button('Present fullscreen', enterFullscreen, { size: 'sm' });

    const searchIn = textInput('', { placeholder: 'Find word across PDF pages', 'aria-label': 'Find text in PDF' });
    const findBtn = button('Search', searchText, { size: 'sm' });

    const stage = el('div', { class: 'preview-stage', style: { overflowX: 'auto', minHeight: '420px' } });
    stage.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const hitSlot = el('div', { class: 'chips' });

    function syncControls() {
      const has = Boolean(pdf);
      prevBtn.disabled = !has || currentPage <= 1;
      nextBtn.disabled = !has || currentPage >= (pdf?.pageCount || 1);
      pageIn.disabled = zoomSel.disabled = presentBtn.disabled = searchIn.disabled = findBtn.disabled = !has;
    }

    async function drawCurrent() {
      if (!pdf) return;
      const rendered = await renderPage(pdf, currentPage, { scale });
      rendered.style.maxWidth = '100%';
      rendered.style.height = 'auto';
      stage.replaceChildren(rendered);
      stage.hidden = false;
      status.textContent = `${pdf.name} (${formatBytes(pdf.file.size)}) · Page ${currentPage} of ${pdf.pageCount}`;
      status.className = 'tool-status';
      syncControls();
    }

    async function goPage(n) {
      if (!pdf) return;
      currentPage = Math.max(1, Math.min(pdf.pageCount, Math.floor(n)));
      pageIn.value = String(currentPage);
      await drawCurrent();
    }

    async function searchText() {
      if (!pdf) return;
      const q = searchIn.value.trim().toLowerCase();
      if (!q) { hitSlot.replaceChildren(); return; }
      const matches = [];
      for (let i = 1; i <= pdf.pageCount; i += 1) {
        const p = await pdf.viewer.getPage(i);
        const content = await p.getTextContent();
        const text = content.items.map((x) => x.str).join(' ').toLowerCase();
        if (text.includes(q)) matches.push(i);
      }
      hitSlot.replaceChildren(...(matches.length
        ? matches.map((pNum) => button(`Page ${pNum}`, () => goPage(pNum), { class: 'chip', size: 'sm' }))
        : [el('span', { class: 'muted' }, `No pages match "${searchIn.value.trim()}".`)]));
    }

    function enterFullscreen() {
      if (stage.hidden) return;
      stage.requestFullscreen?.().catch(() => {});
    }

    async function load(file) {
      if (!file) return;
      try {
        pdf = await openPdf(file);
        currentPage = 1;
        pageIn.max = String(pdf.pageCount);
        pageIn.value = '1';
        hitSlot.replaceChildren();
        await drawCurrent();
      } catch (err) {
        pdf = null;
        stage.hidden = true;
        status.textContent = err.message;
        status.className = 'tool-status is-error';
        syncControls();
      }
    }

    const drop = pdfDrop(([f]) => load(f), { multiple: false, label: 'Drop a PDF to read, search, or present offline' });
    root.append(stack(
      drop.el,
      el('div', { class: 'toolbar' }, prevBtn, field('Page', pageIn), nextBtn, field('Zoom', zoomSel), presentBtn),
      el('div', { class: 'toolbar' }, searchIn, findBtn),
      hitSlot,
      status,
      stage,
    ));
    syncControls();
    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
