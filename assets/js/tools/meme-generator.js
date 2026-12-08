import { el } from '../lib/dom.js';
import { wrapLines } from '../lib/batch-01-imagekit.js';
import { imageLab } from '../lib/image-lab.js';
import { checkbox, field, slider, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    imageLab(root, ctx, {
      label: 'Drop a picture to add top and bottom captions',
      filename: (f, ext) => `${f.name.replace(/\.[^.]+$/, '')}-meme.${ext}`,
      controls(state, update) {
        state.topText = 'WHEN IT RUNS OFFLINE';
        state.bottomText = 'WITH ZERO UPLOADS';
        state.sizePct = 9;
        state.caps = true;

        const topIn = textInput(state.topText, { onInput: () => { state.topText = topIn.value; update(); }, 'aria-label': 'Top text' });
        const botIn = textInput(state.bottomText, { onInput: () => { state.bottomText = botIn.value; update(); }, 'aria-label': 'Bottom text' });
        const sizeSlider = slider({ label: 'Text scale', min: 4, max: 16, value: state.sizePct, format: (v) => `${v}%`, onInput: (v) => { state.sizePct = v; update(); } });
        const capsCheck = checkbox('Convert text to UPPERCASE', state.caps, (v) => { state.caps = v; update(); });

        return [
          el('div', { class: 'grid-2' }, field('Top text', topIn), field('Bottom text', botIn)),
          sizeSlider,
          capsCheck,
        ];
      },
      draw(canvas, context, image, state) {
        const w = canvas.width;
        const h = canvas.height;
        context.drawImage(image.source ?? image, 0, 0, w, h);

        const fontSize = Math.max(18, Math.round((Math.min(w, h) * state.sizePct) / 100));
        context.font = `900 ${fontSize}px Impact, "Arial Black", sans-serif`;
        context.textAlign = 'center';
        context.fillStyle = '#ffffff';
        context.strokeStyle = '#000000';
        context.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
        context.lineJoin = 'round';

        const drawBlock = (raw, fromBottom) => {
          const text = state.caps ? raw.toUpperCase() : raw;
          if (!text.trim()) return;
          const lines = wrapLines(context, text, Math.max(80, w * 0.92)).slice(0, 4);
          const lineH = fontSize * 1.12;
          context.textBaseline = fromBottom ? 'bottom' : 'top';
          lines.forEach((line, idx) => {
            const y = fromBottom
              ? h - Math.max(12, h * 0.04) - (lines.length - 1 - idx) * lineH
              : Math.max(12, h * 0.04) + idx * lineH;
            context.strokeText(line, w / 2, y);
            context.fillText(line, w / 2, y);
          });
        };

        drawBlock(state.topText, false);
        drawBlock(state.bottomText, true);
      },
    });
  },
};
