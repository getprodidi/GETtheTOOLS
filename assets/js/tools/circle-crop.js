import { el } from '../lib/dom.js';
import { formatHex } from '../lib/color.js';
import { imageLab } from '../lib/image-lab.js';
import { colorInput, field, segmented, slider } from '../ui.js';

export default {
  mount(root, ctx) {
    imageLab(root, ctx, {
      label: 'Drop an image to crop into a circle or rounded frame',
      note: 'Choose PNG or WebP to keep transparent corners. JPEG fills transparency with white.',
      filename: (f, ext) => `${f.name.replace(/\.[^.]+$/, '')}-cropped.${ext}`,
      size(image, state) {
        if (state.shape === 'circle') {
          const s = Math.min(image.width, image.height);
          return { width: s, height: s };
        }
        return { width: image.width, height: image.height };
      },
      controls(state, update) {
        state.shape = 'circle';
        state.radiusPct = 24;
        state.borderPx = 0;
        state.borderColor = '#ffffff';
        state.panX = 50;
        state.panY = 50;

        const shapeSel = segmented('cc-shape', [
          ['circle', 'Circle (1:1 avatar)'],
          ['rounded', 'Rounded corners'],
        ], state.shape, (v) => { state.shape = v; radSlider.hidden = v === 'circle'; update(); }, { label: 'Mask shape' });

        const radSlider = slider({ label: 'Corner radius', min: 2, max: 50, value: state.radiusPct, format: (v) => `${v}%`, onInput: (v) => { state.radiusPct = v; update(); } });
        radSlider.hidden = true;
        const borderSlider = slider({ label: 'Border ring', min: 0, max: 32, value: state.borderPx, format: (v) => `${v}px`, onInput: (v) => { state.borderPx = v; update(); } });
        const borderPick = colorInput(state.borderColor, ({ color, valid }) => { if (valid && color) { state.borderColor = formatHex(color); update(); } });
        const panXSlider = slider({ label: 'Horizontal focus', min: 0, max: 100, value: state.panX, format: (v) => `${v}%`, onInput: (v) => { state.panX = v; update(); } });
        const panYSlider = slider({ label: 'Vertical focus', min: 0, max: 100, value: state.panY, format: (v) => `${v}%`, onInput: (v) => { state.panY = v; update(); } });

        return [
          shapeSel,
          radSlider,
          el('div', { class: 'grid-2' }, borderSlider, field('Ring color', borderPick.el)),
          el('div', { class: 'grid-2' }, panXSlider, panYSlider),
        ];
      },
      draw(canvas, context, image, state) {
        const w = canvas.width;
        const h = canvas.height;
        const bw = state.borderPx;
        context.save();
        context.beginPath();
        if (state.shape === 'circle') {
          context.arc(w / 2, h / 2, Math.max(1, w / 2 - bw / 2), 0, Math.PI * 2);
        } else {
          const r = (Math.min(w, h) * state.radiusPct) / 100;
          context.roundRect(bw / 2, bw / 2, Math.max(1, w - bw), Math.max(1, h - bw), r);
        }
        context.clip();
        if (state.shape === 'circle') {
          const sx = Math.max(0, Math.round((image.width - w) * (state.panX / 100)));
          const sy = Math.max(0, Math.round((image.height - h) * (state.panY / 100)));
          context.drawImage(image.source ?? image, sx, sy, w, h, 0, 0, w, h);
        } else {
          context.drawImage(image.source ?? image, 0, 0, w, h);
        }
        context.restore();

        if (bw > 0) {
          context.strokeStyle = state.borderColor;
          context.lineWidth = bw;
          context.beginPath();
          if (state.shape === 'circle') {
            context.arc(w / 2, h / 2, Math.max(1, w / 2 - bw / 2), 0, Math.PI * 2);
          } else {
            const r = (Math.min(w, h) * state.radiusPct) / 100;
            context.roundRect(bw / 2, bw / 2, Math.max(1, w - bw), Math.max(1, h - bw), r);
          }
          context.stroke();
        }
      },
    });
  },
};
