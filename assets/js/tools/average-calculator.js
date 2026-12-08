import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { button, copyField, field, stack, stats, textarea } from '../ui.js';

const SAMPLE = '12, 15, 9, 22, 15, 18';

function show(value) {
  if (!Number.isFinite(value)) return '–';
  if (value === 0) return '0';
  const size = Math.abs(value);
  if (size >= 1e12 || size < 1e-6) return value.toExponential(4).replace('e', ' × 10^');
  if (Number.isInteger(value)) return value.toLocaleString('en-US');
  return formatNumber(Number(value.toPrecision(10)), 6);
}

function parseList(text) {
  const tokens = text.split(/[\s,;]+/).filter(Boolean);
  const numbers = [];
  const bad = [];
  for (const token of tokens) {
    const value = Number(token);
    if (Number.isFinite(value)) numbers.push(value);
    else bad.push(token);
  }
  return { numbers, bad };
}

function summarise(values) {
  const count = values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((total, value) => total + value, 0);
  const mean = sum / count;
  const middle = Math.floor(count / 2);
  const median = count % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;

  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let highest = 0;
  for (const times of counts.values()) if (times > highest) highest = times;
  const modes = highest > 1 ? [...counts.entries()].filter(([, times]) => times === highest).map(([value]) => value) : [];

  const variance = count > 1
    ? values.reduce((total, value) => total + (value - mean) ** 2, 0) / (count - 1)
    : NaN;

  return {
    count, sum, mean, median, modes,
    min: sorted[0],
    max: sorted[count - 1],
    range: sorted[count - 1] - sorted[0],
    deviation: Math.sqrt(variance),
  };
}

export default {
  mount(root, ctx) {
    const input = textarea({
      value: SAMPLE, rows: 6, mono: true, placeholder: 'Paste or type numbers, separated by commas, spaces or new lines',
      onInput: render, 'aria-label': 'Numbers',
    });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const figures = el('div');
    const summary = copyField('Summary');

    function render() {
      const { numbers, bad } = parseList(input.value);
      if (!numbers.length) {
        status.textContent = input.value.trim()
          ? 'No numbers found. Separate the values with commas, spaces or new lines.'
          : 'Enter some numbers to summarise.';
        status.className = 'tool-status is-error';
        figures.replaceChildren();
        summary.set('');
        return;
      }
      if (bad.length) {
        const shown = bad.slice(0, 3).join(', ');
        status.textContent = `These values are not numbers: ${shown}${bad.length > 3 ? ` and ${bad.length - 3} more` : ''}.`;
        status.className = 'tool-status is-error';
        figures.replaceChildren();
        summary.set('');
        return;
      }

      const result = summarise(numbers);
      const modeText = result.modes.length
        ? result.modes.slice(0, 4).map(show).join(', ') + (result.modes.length > 4 ? ` and ${result.modes.length - 4} more` : '')
        : (numbers.length === 1 ? show(numbers[0]) : 'No mode');

      status.textContent = '';
      status.className = 'tool-status';
      figures.replaceChildren(stats([
        ['Count', show(result.count)],
        ['Sum', show(result.sum)],
        ['Mean', show(result.mean)],
        ['Median', show(result.median)],
        ['Mode', modeText],
        ['Smallest', show(result.min)],
        ['Largest', show(result.max)],
        ['Range', show(result.range)],
        ['Std dev (sample)', show(result.deviation)],
      ]));
      summary.set(`Count ${show(result.count)}, mean ${show(result.mean)}, median ${show(result.median)}, sum ${show(result.sum)}`);
    }

    root.append(stack(
      field('Numbers', input, 'Commas, spaces, semicolons and new lines all separate values.'),
      el('div', { class: 'toolbar' },
        button('Load example', () => { input.value = SAMPLE; render(); }, { size: 'sm' }),
        button('Clear', () => { input.value = ''; render(); input.focus(); }, { size: 'sm' })),
      status,
      figures,
      summary.el,
    ));

    if (ctx.text) input.value = ctx.text;
    render();
  },
};
