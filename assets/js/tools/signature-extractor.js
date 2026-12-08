import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { canvasToBlob, loadImage } from '../lib/imaging.js';
import { button, checkbox, colorInput, download, field, fileDrop, slider, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let image = null;
    let stem = 'signature';
    const state = { threshold: 168, contrast: 35, inkColor: '#111111', trim: true };

    const canvas = el('canvas', { class: 'preview-canvas preview-canvas--checker' });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    stage.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a photo or scan of a handwritten signature on paper.');

    const threshSlider = slider({ label: 'Ink cutoff', min: 60, max: 245, step: 1, value: state.threshold, onInput: (v) => { state.threshold = v; processSig(); } });
    const softSlider = slider({ label: 'Edge smoothness', min: 5, max: 80, step: 1, value: state.contrast, onInput: (v) => { state.contrast = v; processSig(); } });
    const inkPick = colorInput(state.inkColor, ({ text, valid }) => { if (valid) { state.inkColor = text; processSig(); } });
    const trimCheck = checkbox('Auto-crop transparent margins', state.trim, (v) => { state.trim = v; processSig(); });

    const saveBtn = button('Download transparent PNG', savePng, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    function hexRgb(hex) {
      const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
      if (!m) return [17, 17, 17];
      const n = parseInt(m[1], 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }

    function processSig() {
      if (!image) return;
      const w = image.width;
      const h = image.height;
      const tmp = document.createElement('canvas');
      tmp.width = w; tmp.height = h;
      const tc = tmp.getContext('2d');
      tc.drawImage(image.source ?? image, 0, 0);
      const data = tc.getImageData(0, 0, w, h);
      const d = data.data;
      const [ir, ig, ib] = hexRgb(state.inkColor);

      let minX = w; let minY = h; let maxX = -1; let maxY = -1;
      const hi = state.threshold;
      const lo = Math.max(0, hi - state.contrast);

      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const i = (y * w + x) * 4;
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          let alpha = 0;
          if (lum <= lo) alpha = 255;
          else if (lum < hi) alpha = Math.round(((hi - lum) / (hi - lo)) * 255);
          d[i] = ir; d[i + 1] = ig; d[i + 2] = ib; d[i + 3] = alpha;
          if (alpha > 8) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
      tc.putImageData(data, 0, 0);

      if (state.trim && maxX >= minX && maxY >= minY) {
        const pad = 12;
        const sx = Math.max(0, minX - pad);
        const sy = Math.max(0, minY - pad);
        const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
        const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);
        canvas.width = sw;
        canvas.height = sh;
        canvas.getContext('2d').drawImage(tmp, sx, sy, sw, sh, 0, 0, sw, sh);
      } else {
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(tmp, 0, 0);
      }
      stage.hidden = false;
      saveBtn.disabled = false;
      status.textContent = `Extracted signature (${canvas.width} × ${canvas.height} px transparent PNG).`;
      status.className = 'tool-status is-ok';
    }

    async function savePng() {
      if (!image) return;
      download(await canvasToBlob(canvas, 'image/png', 1), `${stem}-clean.png`);
    }

    async function openFile(file) {
      if (!file) return;
      image?.close?.();
      image = await loadImage(file);
      stem = fileStem(file.name);
      processSig();
    }

    const drop = fileDrop({
      accept: 'image/*',
      label: 'Drop photo of signature on paper',
      onFiles: ([f]) => f && openFile(f),
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        threshSlider,
        softSlider,
        el('div', { class: 'grid-2' }, field('Signature ink color', inkPick.el), trimCheck),
        el('div', { class: 'toolbar' }, saveBtn)),
      status,
      stage,
    ));

    if (ctx.files?.[0]) openFile(ctx.files[0]);
  },
};
