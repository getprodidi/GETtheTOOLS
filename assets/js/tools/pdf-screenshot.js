import { el } from '../lib/dom.js';
import { canvasToBlob } from '../lib/imaging.js';
import { openPdf, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, download, field, numberInput, select, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    let pageNum = 1;
    let scale = 2;
    let pageCanvas = null;
    let sel = { x1: 0.1, y1: 0.1, x2: 0.9, y2: 0.45 };
    let dragging = false;

    const canvas = el('canvas', { class: 'preview-canvas', style: { cursor: 'crosshair', touchAction: 'none' } });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    stage.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a PDF and drag across the page to capture a PNG region.');

    const pageIn = numberInput(1, { min: 1, step: 1, onInput: () => { pageNum = Math.max(1, Math.min(pdf?.pageCount || 1, Number(pageIn.value) || 1)); renderCurrent(); } });
    const scaleSel = select([['1', '1x (72 DPI)'], ['2', '2x (144 DPI)'], ['3', '3x (216 DPI)'], ['4', '4x (288 DPI)']], '2', (v) => { scale = Number(v); renderCurrent(); });

    const saveBtn = button('Download cropped region PNG', captureCrop, { variant: 'primary', icon: 'download' });
    const fullBtn = button('Reset full page', () => { sel = { x1: 0, y1: 0, x2: 1, y2: 1 }; paint(); }, { size: 'sm' });
    saveBtn.disabled = fullBtn.disabled = true;

    const ptNorm = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
        y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (!pageCanvas) return;
      canvas.setPointerCapture(e.pointerId);
      const p = ptNorm(e);
      dragging = true;
      sel = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      paint();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const p = ptNorm(e);
      sel.x2 = p.x; sel.y2 = p.y;
      paint();
    });
    canvas.addEventListener('pointerup', () => {
      dragging = false;
      if (Math.abs(sel.x2 - sel.x1) < 0.01 || Math.abs(sel.y2 - sel.y1) < 0.01) {
        sel = { x1: 0.05, y1: 0.05, x2: 0.95, y2: 0.95 };
      }
      paint();
    });

    function cropRectPx() {
      const w = pageCanvas.width;
      const h = pageCanvas.height;
      const x = Math.round(Math.min(sel.x1, sel.x2) * w);
      const y = Math.round(Math.min(sel.y1, sel.y2) * h);
      const cw = Math.max(4, Math.round(Math.abs(sel.x2 - sel.x1) * w));
      const ch = Math.max(4, Math.round(Math.abs(sel.y2 - sel.y1) * h));
      return { x, y, cw, ch };
    }

    function paint() {
      if (!pageCanvas) return;
      canvas.width = pageCanvas.width;
      canvas.height = pageCanvas.height;
      const c = canvas.getContext('2d');
      c.drawImage(pageCanvas, 0, 0);
      const r = cropRectPx();
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.fillRect(0, 0, canvas.width, r.y);
      c.fillRect(0, r.y + r.ch, canvas.width, canvas.height - (r.y + r.ch));
      c.fillRect(0, r.y, r.x, r.ch);
      c.fillRect(r.x + r.cw, r.y, canvas.width - (r.x + r.cw), r.ch);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 2;
      c.strokeRect(r.x, r.y, r.cw, r.ch);
      stage.hidden = false;
      status.textContent = `Page ${pageNum}/${pdf.pageCount}: crop region ${r.cw} × ${r.ch} px.`;
      status.className = 'tool-status is-ok';
    }

    async function captureCrop() {
      if (!pageCanvas) return;
      const r = cropRectPx();
      const out = document.createElement('canvas');
      out.width = r.cw;
      out.height = r.ch;
      out.getContext('2d').drawImage(pageCanvas, r.x, r.y, r.cw, r.ch, 0, 0, r.cw, r.ch);
      const blob = await canvasToBlob(out, 'image/png', 1);
      download(blob, `${pdf.name.replace(/\.pdf$/i, '')}-p${pageNum}.png`);
    }

    async function renderCurrent() {
      if (!pdf) return;
      pageCanvas = await renderPage(pdf, pageNum, { scale });
      saveBtn.disabled = fullBtn.disabled = false;
      paint();
    }

    async function loadFile(file) {
      if (!file) return;
      pdf = await openPdf(file);
      pageNum = 1;
      pageIn.max = pdf.pageCount;
      pageIn.value = 1;
      sel = { x1: 0.08, y1: 0.08, x2: 0.92, y2: 0.48 };
      await renderCurrent();
    }

    root.append(stack(
      pdfDrop(([f]) => f && loadFile(f), { multiple: false }).el,
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Page', pageIn), field('Render scale', scaleSel)),
        el('div', { class: 'toolbar' }, fullBtn, saveBtn)),
      status,
      stage,
    ));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
  },
};
