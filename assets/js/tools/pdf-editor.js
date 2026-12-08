import { el } from '../lib/dom.js';
import { clamp } from '../lib/format.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { buildZoomBar } from '../lib/studio-ui.js';
import {
  busy, button, colorInput, download, field, icon,
  numberInput, pickFiles, slider, stack, textInput,
} from '../ui.js';

const RAIL_TOOLS = [
  { id: 'text', label: 'Text label', icon: 'type' },
  { id: 'highlight', label: 'Highlight', icon: 'highlighter' },
  { id: 'rect', label: 'Solid box / Redact', icon: 'square' },
  { id: 'draw', label: 'Freehand ink', icon: 'pen' },
];

export default {
  mount(root, ctx) {
    const view = el('div', { class: 'stack' });
    root.append(view);

    let pdf = null;
    let pageNum = 1;
    let baseCanvas = null;
    let mode = 'text';
    let color = '#ef4444';
    let fontSize = 18;
    let strokeWidth = 4;
    let annotsByPage = new Map();
    let drawing = false;
    let draft = null;
    let zoomFactor = null;
    let studio = null;

    function createStudio() {
      const canvas = el('canvas', { 'aria-label': 'PDF page editor canvas', style: { touchAction: 'none', cursor: 'crosshair' } });
      const frameBox = el('div', { class: 'studio__frame' }, canvas);
      const viewport = el('div', { class: 'studio__viewport' }, frameBox);
      const zoomBar = buildZoomBar({
        onZoomOut: () => { zoomFactor = clamp((zoomFactor || 1) / 1.25, 0.35, 3); applyScale(); },
        onPreset: (f) => { zoomFactor = f; applyScale(); },
        onZoomIn: () => { zoomFactor = clamp((zoomFactor || 1) * 1.25, 0.35, 3); applyScale(); },
        onFit: () => { zoomFactor = null; applyScale(); },
      });
      const stage = el('div', { class: 'studio__stage' }, viewport, zoomBar.el);
      const panel = el('aside', { class: 'studio__panel', 'aria-label': 'PDF studio inspector' });
      const dimFoot = el('span', { class: 'studio__foot-status' });
      const titleEl = el('span', { class: 'studio__bar-title' }, pdf?.name || 'document.pdf');

      const prevBtn = button('', () => stepPage(-1), { size: 'sm', icon: 'chevronLeft', 'aria-label': 'Previous page', title: 'Previous page' });
      const nextBtn = button('', () => stepPage(1), { size: 'sm', icon: 'chevronRight', 'aria-label': 'Next page', title: 'Next page' });
      const undoBtn = button('Undo', () => {
        const list = annotsByPage.get(pageNum);
        if (list?.length) { list.pop(); paint(); renderPanel(); }
      }, { size: 'sm', icon: 'undo' });
      const clearBtn = button('Clear page', () => {
        annotsByPage.set(pageNum, []);
        paint();
        renderPanel();
      }, { size: 'sm', icon: 'trash' });
      const saveBtn = button('Save PDF', savePdf, { size: 'sm', variant: 'primary', icon: 'download' });

      const railButtons = new Map();
      const rail = el('div', { class: 'studio__rail', role: 'toolbar', 'aria-label': 'PDF annotation tools' },
        RAIL_TOOLS.map((t) => {
          const btn = el('button', {
            type: 'button',
            class: `studio__tool${t.id === mode ? ' is-active' : ''}`,
            'aria-label': t.label,
            title: t.label,
            'aria-pressed': String(t.id === mode),
            onClick: () => {
              mode = t.id;
              for (const [k, b] of railButtons) {
                b.classList.toggle('is-active', k === mode);
                b.setAttribute('aria-pressed', String(k === mode));
              }
              renderPanel();
            },
          }, icon(t.icon, 18));
          railButtons.set(t.id, btn);
          return btn;
        }));

      function applyScale() {
        if (!baseCanvas) return;
        const maxW = Math.max(200, viewport.clientWidth - 28);
        const maxH = Math.max(200, Math.min(540, window.innerHeight * 0.62));
        const fitScale = Math.min(1, maxW / baseCanvas.width, maxH / baseCanvas.height);
        const scale = zoomFactor ?? fitScale;
        canvas.style.width = `${Math.max(1, Math.round(baseCanvas.width * scale))}px`;
        canvas.style.height = `${Math.max(1, Math.round(baseCanvas.height * scale))}px`;
        zoomBar.setLabel(`${Math.round(scale * 100)}%`);
      }

      const ptNorm = (e) => {
        const r = canvas.getBoundingClientRect();
        return {
          x: clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1),
          y: clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1),
        };
      };

      function drawAnn(c, ann, w, h) {
        if (ann.type === 'text') {
          c.fillStyle = ann.color;
          c.font = `600 ${ann.size}px Helvetica, Arial, sans-serif`;
          c.textBaseline = 'top';
          c.fillText(ann.text, ann.x * w, ann.y * h);
        } else if (ann.type === 'highlight' || ann.type === 'rect') {
          const x = Math.min(ann.x1, ann.x2) * w;
          const y = Math.min(ann.y1, ann.y2) * h;
          const rw = Math.abs(ann.x2 - ann.x1) * w;
          const rh = Math.abs(ann.y2 - ann.y1) * h;
          c.save();
          if (ann.type === 'highlight') c.globalAlpha = 0.35;
          c.fillStyle = ann.color;
          c.fillRect(x, y, rw, rh);
          c.restore();
        } else if (ann.type === 'draw' && ann.points.length > 1) {
          c.strokeStyle = ann.color;
          c.lineWidth = ann.width;
          c.lineCap = 'round';
          c.lineJoin = 'round';
          c.beginPath();
          c.moveTo(ann.points[0].x * w, ann.points[0].y * h);
          for (let i = 1; i < ann.points.length; i += 1) c.lineTo(ann.points[i].x * w, ann.points[i].y * h);
          c.stroke();
        }
      }

      function paint() {
        if (!baseCanvas) return;
        canvas.width = baseCanvas.width;
        canvas.height = baseCanvas.height;
        const c = canvas.getContext('2d');
        c.drawImage(baseCanvas, 0, 0);
        const pageList = annotsByPage.get(pageNum) || [];
        for (const ann of pageList) drawAnn(c, ann, canvas.width, canvas.height);
        if (draft) drawAnn(c, draft, canvas.width, canvas.height);
        applyScale();
        const total = [...annotsByPage.values()].reduce((s, a) => s + a.length, 0);
        undoBtn.disabled = pageList.length === 0;
        clearBtn.disabled = pageList.length === 0;
        prevBtn.disabled = !pdf || pageNum <= 1;
        nextBtn.disabled = !pdf || pageNum >= pdf.pageCount;
        dimFoot.textContent = `Page ${pageNum} / ${pdf?.pageCount || 1} · ${total} annotations`;
      }

      let noteValue = 'Approved';
      function renderPanel() {
        panel.replaceChildren();
        const pageIn = numberInput(pageNum, {
          min: 1,
          max: pdf?.pageCount || 1,
          step: 1,
          onInput: async () => {
            if (!pdf) return;
            pageNum = clamp(Math.round(Number(pageIn.value) || 1), 1, pdf.pageCount);
            await loadPageCanvas();
            renderPanel();
          },
        });
        const colPick = colorInput(color, ({ text, valid }) => { if (valid) color = text; });
        const noteIn = textInput(noteValue, {
          placeholder: 'Text to stamp on click',
          'aria-label': 'Label text',
          onInput: () => { noteValue = noteIn.value; },
        });
        const sizeSl = slider({
          label: mode === 'text' ? 'Text size' : 'Stroke width',
          min: 10,
          max: 44,
          step: 1,
          value: fontSize,
          format: (v) => `${v} px`,
          onInput: (v) => { fontSize = v; strokeWidth = Math.max(2, Math.round(v / 5)); },
        });
        const activeTitle = RAIL_TOOLS.find((t) => t.id === mode)?.label || mode;
        const pageCountList = [...annotsByPage.entries()].filter(([, arr]) => arr.length);

        panel.append(
          el('section', { class: 'studio__section' },
            el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, activeTitle)),
            mode === 'text' && field('Label text', noteIn),
            field('Color', colPick.el),
            (mode === 'text' || mode === 'draw') && sizeSl,
            el('p', { class: 'field__hint' }, mode === 'text' ? 'Click anywhere on the PDF page to stamp the text note.' : 'Drag directly on the PDF page to draw. Annotations flatten cleanly on save.')),
          el('section', { class: 'studio__section' },
            el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Document navigation')),
            field(`Jump to page (1..${pdf?.pageCount || 1})`, pageIn),
            pageCountList.length
              ? el('p', { class: 'field__hint' }, `Annotated pages: ${pageCountList.map(([p, arr]) => `p.${p} (${arr.length})`).join(', ')}`)
              : el('p', { class: 'field__hint' }, 'No annotations added yet.')),
        );
      }

      canvas.addEventListener('pointerdown', (e) => {
        if (!baseCanvas) return;
        const p = ptNorm(e);
        if (mode === 'text') {
          const list = annotsByPage.get(pageNum) || [];
          list.push({ type: 'text', x: p.x, y: p.y, text: noteValue || 'Note', color, size: fontSize });
          annotsByPage.set(pageNum, list);
          paint();
          renderPanel();
          return;
        }
        canvas.setPointerCapture(e.pointerId);
        drawing = true;
        draft = mode === 'draw'
          ? { type: 'draw', color, width: strokeWidth, points: [p] }
          : { type: mode, color, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
        paint();
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!drawing || !draft) return;
        const p = ptNorm(e);
        if (draft.type === 'draw') draft.points.push(p);
        else { draft.x2 = p.x; draft.y2 = p.y; }
        paint();
      });

      const endDraw = () => {
        if (!drawing || !draft) return;
        drawing = false;
        const list = annotsByPage.get(pageNum) || [];
        if (draft.type === 'draw' && draft.points.length > 1) list.push(draft);
        else if (draft.type !== 'draw' && Math.abs(draft.x2 - draft.x1) > 0.005 && Math.abs(draft.y2 - draft.y1) > 0.005) list.push(draft);
        annotsByPage.set(pageNum, list);
        draft = null;
        paint();
        renderPanel();
      };
      canvas.addEventListener('pointerup', endDraw);
      canvas.addEventListener('pointercancel', endDraw);

      async function loadPageCanvas() {
        if (!pdf) return;
        baseCanvas = await renderPage(pdf, pageNum, { scale: 1.5 });
        titleEl.textContent = pdf.name;
        paint();
      }

      async function stepPage(delta) {
        if (!pdf) return;
        const next = clamp(pageNum + delta, 1, pdf.pageCount);
        if (next === pageNum) return;
        pageNum = next;
        await loadPageCanvas();
        renderPanel();
      }

      async function savePdf() {
        if (!pdf) return;
        await busy(saveBtn, async () => {
          const { PDFDocument, rgb, StandardFonts } = await getPdfLib();
          const doc = await PDFDocument.load(await pdf.file.arrayBuffer());
          const font = await doc.embedFont(StandardFonts.HelveticaBold);
          const pages = doc.getPages();
          const hexRgb = (h) => {
            const m = /^#?([0-9a-f]{6})$/i.exec(h);
            if (!m) return rgb(0.9, 0.2, 0.2);
            const n = parseInt(m[1], 16);
            return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
          };
          for (const [pg, list] of annotsByPage.entries()) {
            const page = pages[pg - 1];
            if (!page || !list.length) continue;
            const { width, height } = page.getSize();
            for (const ann of list) {
              const col = hexRgb(ann.color);
              if (ann.type === 'text') {
                const ptSize = Math.max(8, Math.round(ann.size * 0.8));
                page.drawText(ann.text, { x: ann.x * width, y: height - ann.y * height - ptSize, size: ptSize, font, color: col });
              } else if (ann.type === 'highlight' || ann.type === 'rect') {
                const x = Math.min(ann.x1, ann.x2) * width;
                const top = Math.min(ann.y1, ann.y2) * height;
                const rw = Math.abs(ann.x2 - ann.x1) * width;
                const rh = Math.abs(ann.y2 - ann.y1) * height;
                page.drawRectangle({ x, y: height - top - rh, width: rw, height: rh, color: col, opacity: ann.type === 'highlight' ? 0.35 : 1 });
              } else if (ann.type === 'draw') {
                for (let i = 1; i < ann.points.length; i += 1) {
                  const a = ann.points[i - 1];
                  const b = ann.points[i];
                  page.drawLine({
                    start: { x: a.x * width, y: height - a.y * height },
                    end: { x: b.x * width, y: height - b.y * height },
                    thickness: Math.max(1, ann.width * 0.7),
                    color: col,
                  });
                }
              }
            }
          }
          download(await pdfBlob(doc), pdfName(pdf.name, 'edited'));
        });
      }

      const shell = el('div', { class: 'studio' },
        el('div', { class: 'studio__bar' },
          titleEl,
          prevBtn, nextBtn, undoBtn, clearBtn,
          button('New', () => showDropzone(), { size: 'sm', icon: 'folder' }),
          button('Open PDF', () => pickFiles({ accept: '.pdf,application/pdf' }).then(([f]) => f && loadFile(f)), { size: 'sm', icon: 'upload' }),
          saveBtn),
        el('div', { class: 'studio__workspace' }, rail, stage, panel),
        el('div', { class: 'studio__foot' }, dimFoot, el('span', null, 'Runs in this browser · nothing uploaded')));

      const ro = new ResizeObserver(() => applyScale());
      ro.observe(viewport);
      renderPanel();

      return {
        el: shell,
        loadPageCanvas,
        renderPanel,
        destroy() { ro.disconnect(); },
      };
    }

    async function loadFile(file) {
      if (!file) return;
      pdf = await openPdf(file);
      pageNum = 1;
      annotsByPage = new Map();
      if (!studio) {
        studio = createStudio();
        view.replaceChildren(studio.el);
      }
      await studio.loadPageCanvas();
      studio.renderPanel();
    }

    async function loadExamplePdf() {
      const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      for (let p = 1; p <= 2; p += 1) {
        const pg = doc.addPage([595, 842]);
        pg.drawText(`GETtheTOOLS Sample PDF - Page ${p}`, { x: 54, y: 740, size: 22, font, color: rgb(0.1, 0.1, 0.1) });
        pg.drawText('Annotate with Text, Highlight, Redact box, or Freehand ink directly offline.', { x: 54, y: 700, size: 12, font, color: rgb(0.35, 0.35, 0.35) });
      }
      const bytes = await doc.save();
      await loadFile(new File([bytes], 'example-document.pdf', { type: 'application/pdf' }));
    }

    function showDropzone() {
      studio?.destroy();
      studio = null;
      const drop = pdfDrop(([f]) => f && loadFile(f), { multiple: false });
      drop.el.append(el('div', { class: 'studio__drop-hints' }, button('Load example PDF', loadExamplePdf, { size: 'sm' })));
      view.replaceChildren(drop.el);
    }

    ctx.onCleanup(() => studio?.destroy());
    if (ctx.files?.[0]) loadFile(ctx.files[0]);
    else showDropzone();
  },
};
