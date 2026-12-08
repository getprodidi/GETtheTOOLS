import { el } from '../lib/dom.js';
import { formatHex } from '../lib/color.js';
import { debounce, fileStem } from '../lib/format.js';
import { imageLab } from '../lib/image-lab.js';
import { wrapLines } from '../lib/batch-01-imagekit.js';
import { colorInput, field, segmented, select, slider, textarea } from '../ui.js';

const FONT_STACK = 'system-ui, "Segoe UI", sans-serif';
const WEIGHTS = [['400', 'Regular'], ['600', 'Semibold'], ['700', 'Bold']];

function metricsFor(measure, image, state) {
  const fontSize = Math.max(8, Math.round((image.width * state.size) / 100));
  measure.font = `${state.weight} ${fontSize}px ${FONT_STACK}`;
  const padding = Math.round((image.width * state.padding) / 100);
  const lines = state.text.trim() ? wrapLines(measure, state.text, image.width - padding * 2) : [];
  const lineHeight = Math.round(fontSize * 1.35);
  return {
    fontSize,
    padding,
    lines,
    lineHeight,
    barHeight: lines.length ? lines.length * lineHeight + padding * 2 : 0,
  };
}

export default {
  mount(root, ctx) {
    const measure = document.createElement('canvas').getContext('2d');

    imageLab(root, ctx, {
      label: 'Drop a picture here to caption it',
      hint: 'The bar is added above or below the picture, so the photo itself is never covered.',
      filename: (file, extension) => `${fileStem(file.name)}-caption.${extension}`,
      size: (image, state) => ({
        width: image.width,
        height: image.height + metricsFor(measure, image, state).barHeight,
      }),
      draw: (canvas, context, image, state) => {
        const bar = metricsFor(measure, image, state);
        const above = state.position === 'above';
        const imageY = above ? bar.barHeight : 0;
        if (bar.barHeight) {
          context.fillStyle = state.background;
          context.fillRect(0, above ? 0 : image.height, image.width, bar.barHeight);
        }
        context.drawImage(image.source, 0, imageY, image.width, image.height);
        if (!bar.barHeight) return;
        const top = above ? 0 : image.height;
        const x = state.align === 'left' ? bar.padding
          : state.align === 'right' ? image.width - bar.padding
            : image.width / 2;
        context.fillStyle = state.color;
        context.font = `${state.weight} ${bar.fontSize}px ${FONT_STACK}`;
        context.textAlign = state.align;
        context.textBaseline = 'middle';
        bar.lines.forEach((line, index) => {
          const y = top + bar.padding + bar.lineHeight * index + bar.lineHeight / 2;
          context.fillText(line, x, y);
        });
      },
      controls: (state, update) => {
        Object.assign(state, {
          text: 'A short caption goes here',
          position: 'below',
          align: 'center',
          size: 4.5,
          padding: 3,
          weight: '600',
          color: '#111111',
          background: '#ffffff',
        });
        const refresh = debounce(update, 150);
        const caption = textarea({
          value: state.text,
          rows: 3,
          placeholder: 'Caption text',
          onInput: () => {
            state.text = caption.value;
            refresh();
          },
        });
        const position = segmented('caption-position', [['below', 'Below'], ['above', 'Above']], state.position, (value) => {
          state.position = value;
          update();
        });
        const align = segmented('caption-align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], state.align, (value) => {
          state.align = value;
          update();
        });
        const weight = select(WEIGHTS, state.weight, (value) => {
          state.weight = value;
          update();
        });
        const size = slider({
          label: 'Text size', min: 2, max: 10, step: 0.5, value: state.size,
          format: (value) => `${value}% of width`,
          onInput: (value) => { state.size = value; update(); },
        });
        const padding = slider({
          label: 'Bar padding', min: 0, max: 10, step: 0.5, value: state.padding,
          format: (value) => `${value}% of width`,
          onInput: (value) => { state.padding = value; update(); },
        });
        const textColor = colorInput(state.color, ({ valid, color }) => {
          if (valid) { state.color = formatHex(color).slice(0, 7); update(); }
        });
        const barColor = colorInput(state.background, ({ valid, color }) => {
          if (valid) { state.background = formatHex(color).slice(0, 7); update(); }
        });
        return el('div', { class: 'stack' },
          field('Caption text', caption, 'Line breaks start a new line. Long lines wrap to the picture width.'),
          el('div', { class: 'grid-3' },
            field('Position', position),
            field('Alignment', align),
            field('Font weight', weight)),
          el('div', { class: 'grid-2' },
            field('Text colour', textColor.el),
            field('Bar colour', barColor.el)),
          size,
          padding);
      },
    });
  },
};
