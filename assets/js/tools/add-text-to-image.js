import { el } from '../lib/dom.js';
import { formatHex } from '../lib/color.js';
import { debounce, fileStem } from '../lib/format.js';
import { imageLab } from '../lib/image-lab.js';
import { wrapLines } from '../lib/batch-01-imagekit.js';
import { colorInput, field, select, slider, textarea } from '../ui.js';

const FAMILIES = [
  ['sans', 'Sans (system)'],
  ['serif', 'Serif'],
  ['mono', 'Monospace'],
];

const POSITIONS = [
  ['top-left', 'Top left'], ['top-center', 'Top centre'], ['top-right', 'Top right'],
  ['middle-left', 'Middle left'], ['center', 'Centre'], ['middle-right', 'Middle right'],
  ['bottom-left', 'Bottom left'], ['bottom-center', 'Bottom centre'], ['bottom-right', 'Bottom right'],
];

const familyOf = (value) => (value === 'serif' ? 'Georgia, "Times New Roman", serif'
  : value === 'mono' ? 'ui-monospace, "Courier New", monospace'
    : 'system-ui, "Segoe UI", sans-serif');

export default {
  mount(root, ctx) {
    imageLab(root, ctx, {
      label: 'Drop a photo here to add text',
      hint: 'The text is written into the picture when you download it.',
      filename: (file, extension) => `${fileStem(file.name)}-text.${extension}`,
      note: 'Line breaks start a new line. Long lines wrap inside a margin of the picture width.',
      draw: (canvas, context, image, state) => {
        context.drawImage(image.source, 0, 0, image.width, image.height);
        if (!state.text.trim()) return;
        const size = Math.max(10, Math.round((image.width * state.size) / 100));
        const margin = Math.round(image.width * 0.04);
        context.font = `700 ${size}px ${familyOf(state.family)}`;
        const lines = wrapLines(context, state.text, image.width - margin * 2);
        const lineHeight = Math.round(size * 1.25);
        const blockHeight = lines.length * lineHeight;
        const align = state.position.endsWith('left') ? 'left'
          : state.position.endsWith('right') ? 'right' : 'center';
        const stroke = Math.round((size * state.outline) / 100);
        const inset = margin + Math.ceil(stroke / 2);
        const x = align === 'left' ? inset : align === 'right' ? image.width - inset : image.width / 2;
        const top = state.position.startsWith('top') ? inset
          : state.position.startsWith('bottom') ? image.height - inset - blockHeight
            : (image.height - blockHeight) / 2;
        context.globalAlpha = state.opacity / 100;
        context.textAlign = align;
        context.textBaseline = 'top';
        context.lineJoin = 'round';
        context.miterLimit = 2;
        lines.forEach((line, index) => {
          const y = top + lineHeight * index;
          if (stroke > 0) {
            context.lineWidth = stroke;
            context.strokeStyle = state.outlineColor;
            context.strokeText(line, x, y);
          }
          context.fillStyle = state.color;
          context.fillText(line, x, y);
        });
        context.globalAlpha = 1;
      },
      controls: (state, update) => {
        Object.assign(state, {
          text: 'Your text',
          family: 'sans',
          size: 8,
          outline: 6,
          position: 'bottom-center',
          color: '#ffffff',
          outlineColor: '#000000',
          opacity: 100,
        });
        const refresh = debounce(update, 150);
        const input = textarea({
          value: state.text,
          rows: 2,
          placeholder: 'Text to place on the picture',
          onInput: () => {
            state.text = input.value;
            refresh();
          },
        });
        const position = select(POSITIONS, state.position, (value) => {
          state.position = value;
          update();
        });
        const family = select(FAMILIES, state.family, (value) => {
          state.family = value;
          update();
        });
        const size = slider({
          label: 'Text size', min: 2, max: 20, step: 0.5, value: state.size,
          format: (value) => `${value}% of width`,
          onInput: (value) => { state.size = value; update(); },
        });
        const outline = slider({
          label: 'Outline width', min: 0, max: 20, step: 1, value: state.outline,
          format: (value) => (value ? `${value}% of text size` : 'None'),
          onInput: (value) => { state.outline = value; update(); },
        });
        const opacity = slider({
          label: 'Opacity', min: 10, max: 100, step: 5, value: state.opacity,
          format: (value) => `${value}%`,
          onInput: (value) => { state.opacity = value; update(); },
        });
        const fill = colorInput(state.color, ({ valid, color }) => {
          if (valid) { state.color = formatHex(color).slice(0, 7); update(); }
        });
        const strokeColor = colorInput(state.outlineColor, ({ valid, color }) => {
          if (valid) { state.outlineColor = formatHex(color).slice(0, 7); update(); }
        });
        return el('div', { class: 'stack' },
          field('Text', input),
          el('div', { class: 'grid-3' },
            field('Position', position),
            field('Font', family),
            field('Opacity', opacity)),
          el('div', { class: 'grid-2' },
            field('Text colour', fill.el),
            field('Outline colour', strokeColor.el)),
          size,
          outline);
      },
    });
  },
};
