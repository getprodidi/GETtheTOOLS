import { el } from '../lib/dom.js';
import { formatHex, parseColor, rgbToHsv } from '../lib/color.js';
import { fileStem } from '../lib/format.js';
import { canvasToBlob, loadImage } from '../lib/imaging.js';
import { button, colorInput, download, field, fileDrop, select, slider, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let image = null;
    let stem = 'keyed';
    const state = { keyColor: '#00b140', hueTol: 36, minSat: 24, softness: 16, despill: 65, bgMode: 'transparent', bgColor: '#ffffff' };

    const canvas = el('canvas', { class: 'preview-canvas preview-canvas--checker', style: { cursor: 'crosshair' } });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    stage.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open an image with green or blue screen backdrop.');

    const keyPick = colorInput(state.keyColor, ({ text, valid }) => { if (valid) { state.keyColor = text; redraw(); } });
    const hueSlider = slider({ label: 'Hue tolerance (°)', min: 5, max: 90, step: 1, value: state.hueTol, format: (v) => `${v}°`, onInput: (v) => { state.hueTol = v; redraw(); } });
    const softSlider = slider({ label: 'Edge smoothness', min: 1, max: 50, step: 1, value: state.softness, onInput: (v) => { state.softness = v; redraw(); } });
    const despillSlider = slider({ label: 'Spill suppression', min: 0, max: 100, step: 1, value: state.despill, format: (v) => `${v}%`, onInput: (v) => { state.despill = v; redraw(); } });
    const bgSel = select([['transparent', 'Transparent checkerboard'], ['solid', 'Solid color']], state.bgMode, (v) => { state.bgMode = v; redraw(); });
    const bgPick = colorInput(state.bgColor, ({ text, valid }) => { if (valid) { state.bgColor = text; if (state.bgMode === 'solid') redraw(); } });

    const saveBtn = button('Download keyed PNG', async () => {
      if (!image) return;
      download(await canvasToBlob(canvas, 'image/png', 1), `${stem}-chroma.png`);
    }, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    canvas.addEventListener('click', (e) => {
      if (!image) return;
      const r = canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(image.width - 1, Math.floor(((e.clientX - r.left) / r.width) * image.width)));
      const y = Math.max(0, Math.min(image.height - 1, Math.floor(((e.clientY - r.top) / r.height) * image.height)));
      const tmp = document.createElement('canvas');
      tmp.width = 1; tmp.height = 1;
      tmp.getContext('2d').drawImage(image.source ?? image, x, y, 1, 1, 0, 0, 1, 1);
      const px = tmp.getContext('2d').getImageData(0, 0, 1, 1).data;
      const hex = `#${[px[0], px[1], px[2]].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
      state.keyColor = hex;
      keyPick.set(hex);
      redraw();
    });

    function redraw() {
      if (!image) return;
      const w = image.width;
      const h = image.height;
      canvas.width = w;
      canvas.height = h;
      const c = canvas.getContext('2d');
      c.drawImage(image.source ?? image, 0, 0);
      const img = c.getImageData(0, 0, w, h);
      const d = img.data;

      const parsed = parseColor(state.keyColor) || { r: 0, g: 177, b: 64 };
      const keyHsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
      const greenDom = parsed.g >= parsed.b;
      const despillAmt = state.despill / 100;
      const bgParsed = state.bgMode === 'solid' ? (parseColor(state.bgColor) || { r: 255, g: 255, b: 255 }) : null;

      for (let i = 0; i < d.length; i += 4) {
        let r = d[i]; let g = d[i + 1]; let b = d[i + 2];
        const hsv = rgbToHsv(r, g, b);
        let dh = Math.abs(hsv.h - keyHsv.h);
        if (dh > 180) dh = 360 - dh;

        let alpha = 255;
        if (hsv.s >= state.minSat && hsv.v >= 14) {
          if (dh <= state.hueTol) alpha = 0;
          else if (dh < state.hueTol + state.softness) alpha = Math.round(((dh - state.hueTol) / state.softness) * 255);
        }

        if (despillAmt > 0 && alpha > 0 && alpha < 255) {
          if (greenDom) {
            const cap = (r + b) * 0.5;
            if (g > cap) g = Math.round(g - (g - cap) * despillAmt);
          } else {
            const cap = (r + g) * 0.5;
            if (b > cap) b = Math.round(b - (b - cap) * despillAmt);
          }
        }

        const outA = Math.round((d[i + 3] * alpha) / 255);
        if (bgParsed) {
          const t = outA / 255;
          d[i] = Math.round(r * t + bgParsed.r * (1 - t));
          d[i + 1] = Math.round(g * t + bgParsed.g * (1 - t));
          d[i + 2] = Math.round(b * t + bgParsed.b * (1 - t));
          d[i + 3] = 255;
        } else {
          d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = outA;
        }
      }
      c.putImageData(img, 0, 0);
      stage.hidden = false;
      saveBtn.disabled = false;
      status.textContent = `Key color ${formatHex({ ...parsed, a: 1 }).slice(0, 7)} applied. Click canvas to sample another pixel.`;
      status.className = 'tool-status is-ok';
    }

    async function load(file) {
      if (!file) return;
      image?.close?.();
      image = await loadImage(file);
      stem = fileStem(file.name);
      redraw();
    }

    const drop = fileDrop({ accept: 'image/*', label: 'Drop green/blue screen photo', onFiles: ([f]) => f && load(f) });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Key color', keyPick.el), field('Background replacement', bgSel)),
        field('Solid backdrop color', bgPick.el),
        hueSlider,
        softSlider,
        despillSlider,
        el('div', { class: 'toolbar' },
          button('Green screen preset', () => { state.keyColor = '#00b140'; keyPick.set('#00b140'); redraw(); }, { size: 'sm' }),
          button('Blue screen preset', () => { state.keyColor = '#0047bb'; keyPick.set('#0047bb'); redraw(); }, { size: 'sm' }),
          saveBtn)),
      status,
      stage,
    ));

    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
