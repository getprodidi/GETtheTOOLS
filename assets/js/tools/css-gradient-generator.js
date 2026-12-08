import { el, qs } from '../lib/dom.js';
import { formatHex, randomColor } from '../lib/color.js';
import { clamp } from '../lib/format.js';
import { button, codeBlock, colorInput, field, numberInput, segmented, select, slider, stack } from '../ui.js';

const POSITIONS = [
  ['center', 'Center'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right'],
  ['top left', 'Top left'], ['top right', 'Top right'], ['bottom left', 'Bottom left'], ['bottom right', 'Bottom right'],
];

export default {
  mount(root) {
    const state = {
      type: 'linear',
      angle: 135,
      radialShape: 'circle',
      radialPos: 'center',
      stops: [
        { color: '#c2410c', pos: 0 },
        { color: '#f59e0b', pos: 100 },
      ],
    };

    const preview = el('div', { class: 'gradient-preview', role: 'img', 'aria-label': 'Gradient preview' });
    const stopsHost = el('div', { class: 'stack' });
    const cssBlock = codeBlock();

    const angleSlider = slider({
      label: 'Angle', min: 0, max: 360, step: 1, value: state.angle,
      format: (value) => `${value}°`,
      onInput: (value) => { state.angle = value; renderCss(); },
    });
    const radialShapeSelect = select([['circle', 'Circle'], ['ellipse', 'Ellipse']], state.radialShape, (value) => {
      state.radialShape = value;
      renderCss();
    });
    const radialPosSelect = select(POSITIONS, state.radialPos, (value) => {
      state.radialPos = value;
      renderCss();
    });
    const radialRow = el('div', { class: 'grid-2' }, field('Shape', radialShapeSelect), field('Position', radialPosSelect));

    function buildCss() {
      const sorted = [...state.stops].sort((a, b) => a.pos - b.pos);
      const list = sorted.map((stop) => `${stop.color} ${stop.pos}%`).join(', ');
      if (state.type === 'radial') return `radial-gradient(${state.radialShape} at ${state.radialPos}, ${list})`;
      if (state.type === 'conic') return `conic-gradient(from ${state.angle}deg at ${state.radialPos}, ${list})`;
      return `linear-gradient(${state.angle}deg, ${list})`;
    }

    function renderCss() {
      angleSlider.hidden = state.type === 'radial';
      radialRow.hidden = state.type === 'linear';
      radialShapeSelect.closest('.field').hidden = state.type !== 'radial';
      const gradient = buildCss();
      preview.style.background = gradient;
      cssBlock.pre.textContent = `background: ${gradient};`;
    }

    function paintStops() {
      stopsHost.replaceChildren(...state.stops.map((stop, index) => {
        const picker = colorInput(stop.color, ({ valid, text }) => {
          if (!valid) return;
          stop.color = text;
          renderCss();
        });
        const pos = numberInput(stop.pos, {
          min: 0, max: 100, step: 1, 'aria-label': `Stop ${index + 1} position`,
          onInput: () => {
            stop.pos = clamp(Number(pos.value) || 0, 0, 100);
            renderCss();
          },
        });
        const remove = button('', () => {
          if (state.stops.length <= 2) return;
          state.stops.splice(index, 1);
          paintStops();
          renderCss();
        }, { size: 'sm', icon: 'trash', title: 'Remove stop', 'aria-label': `Remove stop ${index + 1}`, disabled: state.stops.length <= 2 });

        return el('div', { class: 'row' },
          el('div', { style: { flex: '1 1 200px' } }, field(`Stop ${index + 1}`, picker.el)),
          field('Position (%)', pos),
          remove);
      }));
    }

    const typeSwitch = segmented('gradient-type', [['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Conic']], state.type, (value) => {
      state.type = value;
      renderCss();
    }, { label: 'Type' });

    const controls = el('div', { class: 'toolbar' },
      button('Add stop', () => {
        state.stops.push({ color: formatHex(randomColor()), pos: 50 });
        paintStops();
        renderCss();
      }, { size: 'sm', icon: 'plus' }),
      button('Reverse', () => {
        const colors = state.stops.map((s) => s.color).reverse();
        state.stops.forEach((s, i) => { s.color = colors[i]; });
        paintStops();
        renderCss();
      }, { size: 'sm', icon: 'swap' }),
      button('Randomize', () => {
        state.stops.forEach((s) => { s.color = formatHex(randomColor()); });
        state.angle = Math.round(Math.random() * 360);
        qs('input', angleSlider).value = state.angle;
        qs('output', angleSlider).textContent = `${state.angle}°`;
        paintStops();
        renderCss();
      }, { size: 'sm', icon: 'refresh' }));

    root.append(stack(
      preview,
      el('div', { class: 'options' },
        typeSwitch,
        angleSlider,
        radialRow,
        el('h3', { class: 'options__title' }, 'Color stops'),
        controls,
        stopsHost),
      cssBlock.el,
    ));
    paintStops();
    renderCss();
  },
};
