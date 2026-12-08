import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { FORMATS, encodeCanvas, loadImage, supportsWebp } from '../lib/imaging.js';
import { button, download, field, fileDrop, select, slider, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let image = null;
    let file = null;
    let boxes = [];
    let dragStart = null;
    let dragCurrent = null;
    let blockSize = 18;

    const canvas = el('canvas', { class: 'preview-canvas', style: { cursor: 'crosshair', touchAction: 'none' } });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    stage.hidden = true;
    const hint = el('p', { class: 'muted' }, 'Open an image, then drag rectangles over faces, names, or plates to pixelate them.');

    const blockSlider = slider({ label: 'Pixel block size', min: 6, max: 48, value: blockSize, format: (v) => `${v}px`, onInput: (v) => { blockSize = v; redraw(true); } });
    const fmts = [['png', 'PNG'], ['jpeg', 'JPEG']];
    if (supportsWebp()) fmts.push(['webp', 'WebP']);
    const fmtSel = select(fmts, 'png');

    const undoBtn = button('Undo box', () => { boxes.pop(); redraw(true); sync(); }, { size: 'sm' });
    const clearBtn = button('Clear boxes', () => { boxes = []; redraw(true); sync(); }, { size: 'sm' });
    const saveBtn = button('Download PNG', saveOut, { variant: 'primary', icon: 'download' });
    const sendBtn = button('Send to tool', sendOut, { icon: 'arrowRight' });

    function sync() {
      undoBtn.disabled = clearBtn.disabled = !boxes.length;
      saveBtn.disabled = sendBtn.disabled = !image;
    }

    function pixelateRect(ctxC, rect) {
      const rx = Math.max(0, Math.round(rect.x));
      const ry = Math.max(0, Math.round(rect.y));
      const rw = Math.min(canvas.width - rx, Math.round(rect.w));
      const rh = Math.min(canvas.height - ry, Math.round(rect.h));
      if (rw < 2 || rh < 2) return;
      const smallW = Math.max(1, Math.round(rw / blockSize));
      const smallH = Math.max(1, Math.round(rh / blockSize));
      const tmp = document.createElement('canvas');
      tmp.width = smallW;
      tmp.height = smallH;
      tmp.getContext('2d').drawImage(image.source ?? image, rx, ry, rw, rh, 0, 0, smallW, smallH);
      ctxC.imageSmoothingEnabled = false;
      ctxC.drawImage(tmp, 0, 0, smallW, smallH, rx, ry, rw, rh);
      ctxC.imageSmoothingEnabled = true;
    }

    function redraw(showGuides) {
      if (!image) return;
      canvas.width = image.width;
      canvas.height = image.height;
      const c = canvas.getContext('2d');
      c.drawImage(image.source ?? image, 0, 0);
      for (const box of boxes) pixelateRect(c, box);
      if (showGuides && dragStart && dragCurrent) {
        const x = Math.min(dragStart.x, dragCurrent.x);
        const y = Math.min(dragStart.y, dragCurrent.y);
        const w = Math.abs(dragCurrent.x - dragStart.x);
        const h = Math.abs(dragCurrent.y - dragStart.y);
        c.strokeStyle = '#ffffff';
        c.lineWidth = Math.max(2, Math.round(image.width / 250));
        c.setLineDash([6, 4]);
        c.strokeRect(x, y, w, h);
      }
    }

    const pointerPoint = (event) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - r.left) / r.width) * canvas.width,
        y: ((event.clientY - r.top) / r.height) * canvas.height,
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (!image) return;
      canvas.setPointerCapture(e.pointerId);
      dragStart = dragCurrent = pointerPoint(e);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragStart) return;
      dragCurrent = pointerPoint(e);
      redraw(true);
    });
    canvas.addEventListener('pointerup', () => {
      if (!dragStart || !dragCurrent) return;
      const x = Math.min(dragStart.x, dragCurrent.x);
      const y = Math.min(dragStart.y, dragCurrent.y);
      const w = Math.abs(dragCurrent.x - dragStart.x);
      const h = Math.abs(dragCurrent.y - dragStart.y);
      if (w >= 6 && h >= 6) boxes.push({ x, y, w, h });
      dragStart = dragCurrent = null;
      redraw(true);
      sync();
    });

    async function open(next) {
      if (!next) return;
      const loaded = await loadImage(next);
      image?.close?.();
      image = loaded;
      file = next;
      // Start with a centered sample region ready if the user downloads immediately or wants to adjust.
      boxes = [{
        x: Math.round(image.width * 0.25),
        y: Math.round(image.height * 0.25),
        w: Math.max(8, Math.round(image.width * 0.5)),
        h: Math.max(8, Math.round(image.height * 0.5)),
      }];
      stage.hidden = false;
      redraw(true);
      sync();
    }

    async function saveOut() {
      if (!image) return;
      redraw(false);
      const fmt = fmtSel.value;
      const blob = await encodeCanvas(canvas, { format: fmt, quality: 0.92 });
      download(blob, `${fileStem(file.name)}-pixelated.${FORMATS[fmt].ext}`);
      redraw(true);
    }

    async function sendOut() {
      if (!image) return;
      redraw(false);
      const fmt = fmtSel.value;
      const blob = await encodeCanvas(canvas, { format: fmt, quality: 0.92 });
      const { openSendFilesDialog } = await import('../app/chain.js');
      openSendFilesDialog([new File([blob], `${fileStem(file.name)}-pixelated.${FORMATS[fmt].ext}`, { type: blob.type })]);
    }

    const drop = fileDrop({ accept: 'image/*', multiple: false, label: 'Drop an image to pixelate', onFiles: ([f]) => open(f) });
    fmtSel.addEventListener('change', () => {
      if (saveBtn.lastChild) saveBtn.lastChild.textContent = `Download ${FORMATS[fmtSel.value].ext.toUpperCase()}`;
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Pixelation brush'), blockSlider),
      el('div', { class: 'toolbar' }, undoBtn, clearBtn, field('Format', fmtSel), saveBtn, sendBtn),
      hint,
      stage,
    ));

    sync();
    if (ctx.files?.[0]) open(ctx.files[0]);
    return () => image?.close?.();
  },
};
