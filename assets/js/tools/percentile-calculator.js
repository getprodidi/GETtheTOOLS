import { el } from '../lib/dom.js';
import { describeNumbers, quantile } from '../lib/batch-12-csv.js';
import { button, copyField, field, numberInput, stack, stats, table, textarea } from '../ui.js';

const SAMPLE = '14, 18, 22, 23, 25, 29, 31, 35, 38, 42, 44, 98';

export default {
  mount(root, ctx) {
    const input = textarea({ value: ctx.text || SAMPLE, rows: 5, mono: true, placeholder: 'Paste numbers separated by commas, spaces, or lines', 'aria-label': 'Dataset numbers', onInput: render });
    const customP = numberInput(90, { min: 0, max: 100, step: 0.5, onInput: render });
    const customOut = copyField('Custom percentile result');
    const statSlot = el('div');
    const pctTableSlot = el('div');
    const outlierNote = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function render() {
      const rawNums = input.value.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite);
      if (!rawNums.length) {
        statSlot.replaceChildren(); pctTableSlot.replaceChildren(); customOut.set('');
        outlierNote.textContent = 'Enter at least one number to compute quartiles and percentiles.';
        outlierNote.className = 'tool-status';
        return;
      }
      const sorted = [...rawNums].sort((a, b) => a - b);
      const d = describeNumbers(sorted);
      const pVal = Math.max(0, Math.min(100, Number(customP.value) || 0));
      const cRes = quantile(sorted, pVal / 100);
      customOut.set(`P${pVal} = ${cRes.toFixed(4).replace(/\.?0+$/, '')}`);

      statSlot.replaceChildren(stats([
        ['Count', String(d.count)],
        ['Q1 (25th)', d.q1.toFixed(2)],
        ['Median (50th)', d.median.toFixed(2)],
        ['Q3 (75th)', d.q3.toFixed(2)],
        ['IQR', d.iqr.toFixed(2)],
        ['Outliers (Tukey)', String(d.outliers.length)],
      ]));

      const milestones = [5, 10, 25, 50, 75, 90, 95, 99];
      pctTableSlot.replaceChildren(table(
        ['Percentile', 'Value', 'Percentile rank meaning'],
        milestones.map((p) => [`P${p}`, quantile(sorted, p / 100).toFixed(4).replace(/\.?0+$/, ''), `${p}% of values fall at or below this figure`]),
      ));

      outlierNote.textContent = d.outliers.length
        ? `Outliers outside [${d.lowFence.toFixed(2)}, ${d.highFence.toFixed(2)}]: ${d.outliers.join(', ')}`
        : `No Tukey outliers outside fence [${d.lowFence.toFixed(2)}, ${d.highFence.toFixed(2)}].`;
      outlierNote.className = 'tool-status is-ok';
    }

    root.append(stack(
      field('Numeric values', input),
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Custom percentile lookup'), field('Percentile (0-100)', customP)),
      el('div', { class: 'toolbar' }, button('Load example', () => { input.value = SAMPLE; render(); }), button('Clear', () => { input.value = ''; render(); })),
      outlierNote,
      customOut.el,
      statSlot,
      pctTableSlot,
    ));

    render();
  },
};
