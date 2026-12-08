import { el } from '../lib/dom.js';
import { loadImage } from '../lib/imaging.js';
import { button, field, fileDrop, segmented, slider, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let imgA = null;
    let imgB = null;
    let fileAName = '';
    let fileBName = '';
    const state = { mode: 'slider', split: 50, diffPct: 0 };

    const canvas = el('canvas', { class: 'preview-canvas' });
    const stage = el('div', { class: 'preview-stage preview-stage--checker' }, canvas);
    stage.hidden = true;
    const statSlot = el('div');

    const modePicker = segmented('cmp-mode', [
      ['slider', 'Split curtain'],
      ['side', 'Side by side'],
      ['diff', 'Pixel diff'],
    ], state.mode, (v) => { state.mode = v; splitSlider.hidden = v !== 'slider'; redraw(); }, { label: 'Comparison view' });

    const splitSlider = slider({ label: 'Curtain position', min: 0, max: 100, value: state.split, format: (v) => `${v}%`, onInput: (v) => { state.split = v; redraw(); } });

    function computeDiff(a, b) {
      const w = Math.max(a.width, b.width);
      const h = Math.max(a.height, b.height);
      const cA = document.createElement('canvas'); cA.width = w; cA.height = h;
      const cB = document.createElement('canvas'); cB.width = w; cB.height = h;
      const ctxA = cA.getContext('2d'); ctxA.drawImage(a.source ?? a, 0, 0);
      const ctxB = cB.getContext('2d'); ctxB.drawImage(b.source ?? b, 0, 0);
      const dA = ctxA.getImageData(0, 0, w, h).data;
      const dB = ctxB.getImageData(0, 0, w, h).data;
      const out = ctxA.createImageData(w, h);
      let changed = 0;
      for (let i = 0; i < dA.length; i += 4) {
        const delta = Math.abs(dA[i] - dB[i]) + Math.abs(dA[i + 1] - dB[i + 1]) + Math.abs(dA[i + 2] - dB[i + 2]) + Math.abs(dA[i + 3] - dB[i + 3]);
        if (delta > 12) {
          changed += 1;
          out.data[i] = 239; out.data[i + 1] = 68; out.data[i + 2] = 68; out.data[i + 3] = 255;
        } else {
          const gray = Math.round((dA[i] + dA[i + 1] + dA[i + 2]) / 3 * 0.4);
          out.data[i] = out.data[i + 1] = out.data[i + 2] = gray; out.data[i + 3] = 255;
        }
      }
      return { w, h, imgData: out, diffPct: (changed / (w * h)) * 100 };
    }

    function redraw() {
      if (!imgA || !imgB) return;
      const w = Math.max(imgA.width, imgB.width);
      const h = Math.max(imgA.height, imgB.height);
      const ctxC = canvas.getContext('2d');

      if (state.mode === 'side') {
        canvas.width = imgA.width + imgB.width + 12;
        canvas.height = h;
        ctxC.clearRect(0, 0, canvas.width, canvas.height);
        ctxC.drawImage(imgA.source ?? imgA, 0, 0);
        ctxC.drawImage(imgB.source ?? imgB, imgA.width + 12, 0);
      } else if (state.mode === 'diff') {
        const diff = computeDiff(imgA, imgB);
        state.diffPct = diff.diffPct;
        canvas.width = diff.w;
        canvas.height = diff.h;
        ctxC.putImageData(diff.imgData, 0, 0);
      } else {
        const diff = computeDiff(imgA, imgB);
        state.diffPct = diff.diffPct;
        canvas.width = w;
        canvas.height = h;
        const cut = Math.round((w * state.split) / 100);
        ctxC.clearRect(0, 0, w, h);
        ctxC.drawImage(imgB.source ?? imgB, 0, 0);
        ctxC.save();
        ctxC.beginPath();
        ctxC.rect(0, 0, cut, h);
        ctxC.clip();
        ctxC.drawImage(imgA.source ?? imgA, 0, 0);
        ctxC.restore();
        ctxC.fillStyle = '#ffffff';
        ctxC.fillRect(cut - 1, 0, 2, h);
      }

      stage.hidden = false;
      statSlot.replaceChildren(stats([
        ['Image A', `${imgA.width}×${imgA.height}${fileAName ? ` (${fileAName})` : ''}`],
        ['Image B', `${imgB.width}×${imgB.height}${fileBName ? ` (${fileBName})` : ''}`],
        ['Changed pixels', `${state.diffPct.toFixed(2)}%`],
      ]));
    }

    const dropA = fileDrop({
      accept: 'image/*', multiple: false, compact: true, label: 'Drop Image A (Before)',
      onFiles: async ([f]) => { imgA?.close(); imgA = await loadImage(f); fileAName = f.name; redraw(); },
    });
    const dropB = fileDrop({
      accept: 'image/*', multiple: false, compact: true, label: 'Drop Image B (After)',
      onFiles: async ([f]) => { imgB?.close(); imgB = await loadImage(f); fileBName = f.name; redraw(); },
    });

    root.append(stack(
      el('div', { class: 'grid-2' }, dropA.el, dropB.el),
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Compare mode'), modePicker, splitSlider),
      statSlot,
      stage,
    ));

    if (ctx.files?.length >= 2) {
      Promise.all([loadImage(ctx.files[0]), loadImage(ctx.files[1])]).then(([a, b]) => {
        imgA = a; imgB = b;
        fileAName = ctx.files[0].name; fileBName = ctx.files[1].name;
        redraw();
      });
    }

    return () => { imgA?.close(); imgB?.close(); };
  },
};
