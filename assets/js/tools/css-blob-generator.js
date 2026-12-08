import { el } from '../lib/dom.js';
import { button, codeBlock, slider, stack } from '../ui.js';

const PRESETS = [
  ['Circle', [50, 50, 50, 50], [50, 50, 50, 50], 0],
  ['Blob', [62, 38, 70, 30], [34, 68, 32, 66], 0],
  ['Leaf', [0, 100, 0, 100], [0, 100, 0, 100], 12],
  ['Drop', [50, 50, 50, 50], [62, 62, 38, 38], 0],
  ['Pebble', [42, 58, 55, 45], [60, 42, 58, 40], -8],
  ['Wave', [30, 70, 70, 30], [70, 30, 30, 70], 0],
];

const CORNERS = ['Top-left', 'Top-right', 'Bottom-right', 'Bottom-left'];

export default {
  mount(root) {
    const state = { size: 220, h: [62, 38, 70, 30], v: [34, 68, 32, 66], rotate: 0 };

    const blob = el('div', { role: 'img', 'aria-label': 'Blob preview', style: { background: 'var(--ink)', maxWidth: '100%' } });
    const stage = el('div', { class: 'preview-stage' }, blob);
    const css = codeBlock('');

    const hSliders = CORNERS.map((label, index) => slider({
      label: `${label} X`, min: 0, max: 100, step: 1, value: state.h[index],
      format: (value) => `${value}%`,
      onInput: (value) => {
        state.h[index] = value;
        paint();
      },
    }));

    const vSliders = CORNERS.map((label, index) => slider({
      label: `${label} Y`, min: 0, max: 100, step: 1, value: state.v[index],
      format: (value) => `${value}%`,
      onInput: (value) => {
        state.v[index] = value;
        paint();
      },
    }));

    const sizeSlider = slider({
      label: 'Size', min: 80, max: 320, step: 2, value: state.size,
      format: (value) => `${value} px`,
      onInput: (value) => {
        state.size = value;
        paint();
      },
    });

    const rotateSlider = slider({
      label: 'Rotation', min: -45, max: 45, step: 1, value: state.rotate,
      format: (value) => `${value}°`,
      onInput: (value) => {
        state.rotate = value;
        paint();
      },
    });

    const chips = el('div', { class: 'chips' }, PRESETS.map(([name, h, v, rotate]) => button(name, () => {
      state.h = [...h];
      state.v = [...v];
      state.rotate = rotate;
      syncSliders();
      paint();
    }, { size: 'sm', class: 'chip' })));

    const setSlider = (wrapper, value, text) => {
      wrapper.querySelector('input').value = String(value);
      wrapper.querySelector('output').textContent = text;
    };

    function syncSliders() {
      hSliders.forEach((wrapper, index) => setSlider(wrapper, state.h[index], `${state.h[index]}%`));
      vSliders.forEach((wrapper, index) => setSlider(wrapper, state.v[index], `${state.v[index]}%`));
      setSlider(rotateSlider, state.rotate, `${state.rotate}°`);
    }

    function radiusValue() {
      return `${state.h.map((value) => `${value}%`).join(' ')} / ${state.v.map((value) => `${value}%`).join(' ')}`;
    }

    function paint() {
      blob.style.width = `${state.size}px`;
      blob.style.aspectRatio = '1';
      blob.style.borderRadius = radiusValue();
      blob.style.transform = `rotate(${state.rotate}deg)`;

      const lines = [
        '.blob {',
        `  width: ${state.size}px;`,
        `  height: ${state.size}px;`,
        '  background: currentColor;',
        `  border-radius: ${radiusValue()};`,
      ];
      if (state.rotate !== 0) lines.push(`  transform: rotate(${state.rotate}deg);`);
      lines.push('}');
      css.pre.textContent = lines.join('\n');
    }

    root.append(stack(
      stage,
      el('div', { class: 'options' },
        sizeSlider,
        el('h3', { class: 'options__title' }, 'Horizontal radii'),
        el('div', { class: 'grid-2' }, ...hSliders),
        el('h3', { class: 'options__title' }, 'Vertical radii'),
        el('div', { class: 'grid-2' }, ...vSliders),
        rotateSlider,
        chips),
      css.el,
    ));

    paint();
  },
};
