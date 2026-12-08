import { el } from '../lib/dom.js';
import { formatHex, mixColors, parseColor, randomColor } from '../lib/color.js';
import { button, codeBlock, colorInput, field, select, slider, stack } from '../ui.js';

const PATTERNS = [
  ['stripes', 'Diagonal stripes'],
  ['checks', 'Checks'],
  ['dots', 'Dots'],
  ['grid', 'Grid'],
  ['cross', 'Diagonal cross'],
];

export default {
  mount(root) {
    const state = { pattern: 'stripes', a: '#1d1b17', b: '#f5f5f5', scale: 24, thickness: 6, angle: 45 };

    const preview = el('div', { style: { width: '100%', maxWidth: '560px', height: '280px', borderRadius: 'var(--r-s)', border: '1px solid var(--line-strong)' } });
    const stage = el('div', { class: 'preview-stage' }, preview);
    const css = codeBlock('');
    const hint = el('div');
    const angleField = slider({
      label: 'Angle', min: 0, max: 180, step: 5, value: state.angle,
      format: (value) => `${value}°`,
      onInput: (value) => {
        state.angle = value;
        paint();
      },
    });

    const patternSelect = select(PATTERNS, state.pattern, (value) => {
      state.pattern = value;
      paint();
    });

    const pickerA = colorInput(state.a, ({ color, text, valid }) => {
      if (!valid || !color) return;
      state.a = text;
      paint();
    });
    const pickerB = colorInput(state.b, ({ color, text, valid }) => {
      if (!valid || !color) return;
      state.b = text;
      paint();
    });

    const scaleSlider = slider({
      label: 'Repeat size', min: 6, max: 80, step: 1, value: state.scale,
      format: (value) => `${value} px`,
      onInput: (value) => {
        state.scale = value;
        paint();
      },
    });

    const thicknessSlider = slider({
      label: 'Line thickness', min: 1, max: 24, step: 1, value: state.thickness,
      format: (value) => `${value} px`,
      onInput: (value) => {
        state.thickness = value;
        paint();
      },
    });

    function build() {
      const { pattern, a, b, thickness } = state;
      const period = Math.max(state.scale, thickness + 1);
      const color = parseColor(a);
      const tint = color ? `rgba(${color.r}, ${color.g}, ${color.b}, 0.38)` : a;
      let image = '';
      let size = '';

      if (pattern === 'stripes') {
        image = `repeating-linear-gradient(${state.angle}deg, ${a} 0 ${thickness}px, ${b} ${thickness}px ${period}px)`;
      } else if (pattern === 'checks') {
        image = `repeating-linear-gradient(0deg, ${tint} 0 ${thickness}px, transparent ${thickness}px ${period}px), repeating-linear-gradient(90deg, ${tint} 0 ${thickness}px, transparent ${thickness}px ${period}px)`;
      } else if (pattern === 'dots') {
        image = `radial-gradient(circle at center, ${a} ${thickness}px, transparent ${thickness + 1}px)`;
        size = `${period}px ${period}px`;
      } else if (pattern === 'grid') {
        image = `repeating-linear-gradient(0deg, ${a} 0 ${thickness}px, transparent ${thickness}px ${period}px), repeating-linear-gradient(90deg, ${a} 0 ${thickness}px, transparent ${thickness}px ${period}px)`;
      } else {
        image = `repeating-linear-gradient(45deg, ${a} 0 ${thickness}px, transparent ${thickness}px ${period}px), repeating-linear-gradient(-45deg, ${a} 0 ${thickness}px, transparent ${thickness}px ${period}px)`;
      }

      return { image, size, color: b, clamped: period !== state.scale };
    }

    function paint() {
      const { image, size, color, clamped } = build();
      angleField.hidden = state.pattern !== 'stripes';

      preview.style.backgroundColor = color;
      preview.style.backgroundImage = image;
      preview.style.backgroundSize = size;

      const lines = ['.pattern {', `  background-color: ${color};`, `  background-image: ${image};`];
      if (size) lines.push(`  background-size: ${size};`);
      lines.push('}');
      css.pre.textContent = lines.join('\n');

      hint.replaceChildren();
      if (clamped) hint.append(el('p', { class: 'muted', style: { margin: '0', fontSize: '12px' } }, 'The repeat size is widened here because it is smaller than the line thickness.'));
    }

    root.append(stack(
      stage,
      el('div', { class: 'options' },
        field('Pattern', patternSelect),
        el('div', { class: 'grid-2' },
          field('Color A', pickerA.el),
          field('Color B', pickerB.el)),
        scaleSlider,
        thicknessSlider,
        angleField,
        el('div', { class: 'toolbar' },
          button('Random colors', () => {
            const base = randomColor();
            pickerA.set(formatHex(base));
            pickerB.set(formatHex({ ...mixColors(base, { r: 255, g: 255, b: 255 }, 0.85), a: 1 }));
          }, { size: 'sm', icon: 'refresh' })),
        hint),
      css.el,
    ));

    paint();
  },
};
