import { el } from '../lib/dom.js';
import { codeBlock, field, notice, numberInput, segmented, select, stack, stats } from '../ui.js';

const PHI = (1 + Math.sqrt(5)) / 2;
const fmt = (value, digits = 2) => String(+value.toFixed(digits));

const stepOptions = (count) => Array.from({ length: count + 1 }, (_, index) => [String(index), String(index)]);

function diagram() {
  const width = 600;
  const height = width / PHI;
  const squares = [];
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;
  for (let i = 0; i < 8; i += 1) {
    if (w < 4 || h < 4) break;
    if (w >= h) {
      squares.push({ x, y, size: h });
      x += h;
      w -= h;
    } else {
      squares.push({ x, y, size: w });
      y += w;
      h -= w;
    }
  }
  const rects = squares.map((square, index) => (
    `<rect x="${square.x.toFixed(2)}" y="${square.y.toFixed(2)}" width="${square.size.toFixed(2)}" height="${square.size.toFixed(2)}" style="fill:var(--${index % 2 === 0 ? 'surface' : 'surface-2'});stroke:var(--line-strong);stroke-width:1"/>`
  )).join('');
  return `<svg viewBox="0 0 ${width} ${height.toFixed(2)}" width="100%" role="img" aria-label="Golden rectangle cut into nested squares"><rect x="0.5" y="0.5" width="${width - 1}" height="${(height - 1).toFixed(2)}" style="fill:none;stroke:var(--ink);stroke-width:1.5"/>${rects}</svg>`;
}

export default {
  mount(root) {
    const state = { total: 960, base: 16, up: 4, down: 1, unit: 'rem', rem: 16, sample: 'Golden section' };

    const diagramBox = el('div', { style: { width: '100%', maxWidth: '520px' }, html: diagram() });
    const stage = el('div', { class: 'preview-stage' }, diagramBox);
    const figures = el('div');
    const ladder = el('div', { class: 'stack', style: { gap: '4px' } });
    const css = codeBlock('');
    const error = el('div');

    const totalInput = numberInput(state.total, { min: 100, max: 4000, step: 10, 'aria-label': 'Total size in pixels', onInput: (event) => { state.total = Number(event.target.value); paint(); } });
    const baseInput = numberInput(state.base, { min: 8, max: 32, step: 1, 'aria-label': 'Base size in pixels', onInput: (event) => { state.base = Number(event.target.value); paint(); } });
    const upSelect = select(stepOptions(5).slice(1), String(state.up), (value) => { state.up = Number(value); paint(); });
    const downSelect = select(stepOptions(3), String(state.down), (value) => { state.down = Number(value); paint(); });
    const sampleInput = el('input', {
      class: 'input', type: 'text', value: state.sample, spellcheck: false, 'aria-label': 'Sample text',
      onInput: (event) => { state.sample = event.target.value || 'Aa'; paint(); },
    });
    const unitSwitch = segmented('golden-unit', [['rem', 'rem'], ['px', 'px']], state.unit, (value) => {
      state.unit = value;
      paint();
    }, { label: 'CSS unit' });

    function fail(message) {
      error.replaceChildren(notice(message, 'error'));
      figures.replaceChildren();
      ladder.replaceChildren();
      css.pre.textContent = '';
    }

    function paint() {
      error.replaceChildren();
      if (!Number.isFinite(state.total) || state.total <= 0) {
        fail('Enter a total size above 0 pixels to split it.');
        return;
      }
      if (!Number.isFinite(state.base) || state.base <= 0) {
        fail('Enter a base size above 0 pixels for the scale.');
        return;
      }

      const larger = (state.total * PHI) / (1 + PHI);
      const smaller = state.total - larger;

      const steps = [];
      for (let index = -state.down; index <= state.up; index += 1) {
        steps.push({ index, px: state.base * PHI ** index });
      }
      const ascending = [...steps].sort((a, b) => a.px - b.px);

      ladder.replaceChildren(...[...steps].reverse().map((step) => (
        el('div', { class: 'row', style: { alignItems: 'baseline', gap: '16px', padding: '6px 0', borderTop: '1px solid var(--line)' } },
          el('span', { style: { flex: '0 0 64px', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--muted)' } }, `step ${step.index > 0 ? `+${step.index}` : step.index}`),
          el('span', { style: { flex: '1', minWidth: '0', fontSize: `${step.px.toFixed(2)}px`, lineHeight: '1.1', fontWeight: step.px > state.base ? '600' : '400', overflowWrap: 'anywhere' } }, state.sample),
          el('span', { style: { flex: '0 0 76px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--muted)' } }, `${fmt(step.px)} px`))
      )));

      figures.replaceChildren(stats([
        ['Total', `${fmt(state.total)} px`],
        ['Larger part', `${fmt(larger)} px`],
        ['Smaller part', `${fmt(smaller)} px`],
        ['Larger / smaller', PHI.toFixed(3)],
      ]));

      const declarations = ascending.map((step, index) => {
        const value = state.unit === 'rem' ? `${fmt(step.px / state.rem, 3)}rem` : `${fmt(step.px)}px`;
        return `  --text-${index + 1}: ${value}; /* ${fmt(step.px)}px */`;
      });
      css.pre.textContent = `:root {\n  --phi: ${PHI.toFixed(6)};\n${declarations.join('\n')}\n}`;
    }

    root.append(stack(
      stage,
      figures,
      el('div', { class: 'options' },
        el('div', { class: 'grid-3' },
          field('Total to split (px)', totalInput),
          field('Base size (px)', baseInput),
          unitSwitch),
        el('div', { class: 'grid-3' },
          field('Steps above base', upSelect),
          field('Steps below base', downSelect),
          field('Sample text', sampleInput)),
        error),
      el('h3', { class: 'options__title' }, 'Scale specimens'),
      ladder,
      css.el,
    ));

    paint();
  },
};
