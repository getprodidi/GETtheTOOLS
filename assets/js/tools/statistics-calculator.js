import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { computeStatistics } from '../lib/wave3.js';
import { button, copyWithToast, stack, stats, table, textarea } from '../ui.js';

const SAMPLE = '14, 15, 16, 16, 17, 18, 19, 20, 21, 22, 22, 24, 58, 13, 18, 19';

function renderHistogramSvg(bins) {
  const W = 560; const H = 170; const pad = 26;
  const maxC = Math.max(1, ...bins.map((b) => b.count));
  const barW = (W - pad * 2) / bins.length;
  const bars = bins.map((b, i) => {
    const bh = Math.round(((H - pad * 2) * b.count) / maxC);
    const x = pad + i * barW + 2;
    const y = H - pad - bh;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(4, barW - 4).toFixed(1)}" height="${bh}" fill="currentColor" opacity="0.82" rx="2"><title>${b.start.toFixed(1)} to ${b.end.toFixed(1)}: ${b.count}</title></rect>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="170" role="img" aria-label="Distribution histogram" style="color: var(--ink); max-width: 100%;">${bars}<line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="var(--line-strong)" stroke-width="1"/></svg>`;
}

export default {
  mount(root, ctx) {
    const numIn = textarea({
      value: ctx.text || SAMPLE,
      rows: 5,
      placeholder: 'Enter numbers separated by commas, spaces, tabs, or newlines',
      'aria-label': 'Dataset numbers',
      onInput: analyze,
    });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const statSlot = el('div');
    const histSlot = el('div', { class: 'panel' });
    const detailSlot = el('div');

    function analyze() {
      const matches = (numIn.value || '').match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) || [];
      if (!matches.length) {
        statSlot.replaceChildren();
        histSlot.replaceChildren();
        detailSlot.replaceChildren();
        status.textContent = 'Enter numbers to calculate statistics.';
        status.className = 'tool-status';
        return;
      }
      try {
        const s = computeStatistics(matches);
        const f = (n) => formatNumber(n, 4);
        statSlot.replaceChildren(stats([
          ['Count (n)', String(s.count)],
          ['Mean', f(s.mean)],
          ['Median', f(s.median)],
          ['Std Dev (Sample)', f(s.stdSample)],
        ]));
        histSlot.innerHTML = renderHistogramSvg(s.histogram);
        detailSlot.replaceChildren(table(['Metric', 'Value'], [
          ['Sum', f(s.sum)],
          ['Min / Max / Range', `${f(s.min)} / ${f(s.max)} / ${f(s.range)}`],
          ['Mode(s)', s.modes.length ? s.modes.map(f).join(', ') : 'No repeated mode'],
          ['Variance (Sample / Pop)', `${f(s.varianceSample)} / ${f(s.variancePop)}`],
          ['Std Dev (Population)', f(s.stdPop)],
          ['Quartiles (Q1 / Q3 / IQR)', `${f(s.q1)} / ${f(s.q3)} / ${f(s.iqr)}`],
          ['Skewness', f(s.skewness)],
          ['Outliers (1.5x IQR)', s.outliers.length ? s.outliers.map(f).join(', ') : 'None'],
        ]));
        status.textContent = `Analyzed ${s.count} values (${s.outliers.length} outlier${s.outliers.length === 1 ? '' : 's'}).`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      numIn,
      el('div', { class: 'toolbar' },
        button('Load example', () => { numIn.value = SAMPLE; analyze(); }, { size: 'sm' }),
        button('Copy summary', () => {
          const matches = (numIn.value || '').match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) || [];
          if (!matches.length) return;
          const s = computeStatistics(matches);
          copyWithToast(`n=${s.count}, mean=${s.mean.toFixed(4)}, median=${s.median.toFixed(4)}, sd=${s.stdSample.toFixed(4)}, IQR=${s.iqr.toFixed(4)}`, 'Summary copied');
        }, { size: 'sm' })),
      status,
      statSlot,
      histSlot,
      detailSlot,
    ));

    analyze();
  },
};
