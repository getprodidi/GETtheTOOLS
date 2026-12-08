import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { formatNumber } from '../lib/format.js';
import { button, downloadText, field, numberInput, stack, stats, table } from '../ui.js';

const cur = (n) => `$${formatNumber(n, 2)}`;

function revenueChartSvg(points) {
  const W = 580; const H = 180; const pad = 28;
  const maxVal = Math.max(1, ...points.map((p) => p.mrr));
  const barW = (W - pad * 2) / points.length;
  const bars = points.map((p, i) => {
    const bh = Math.round(((H - pad * 2) * p.mrr) / maxVal);
    const x = pad + i * barW + 2;
    const y = H - pad - bh;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(3, barW - 4).toFixed(1)}" height="${bh}" fill="currentColor" opacity="0.85" rx="2"><title>Month ${p.month}: ${cur(p.mrr)}</title></rect>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="180" role="img" aria-label="Projected monthly revenue chart" style="color: var(--ink); max-width: 100%;">${bars}<line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="var(--line-strong)" stroke-width="1"/></svg>`;
}

export default {
  mount(root) {
    const startMrrIn = numberInput(5000, { min: 0, step: 250, onInput: calc });
    const growthIn = numberInput(12, { min: -50, max: 200, step: 0.5, onInput: calc });
    const churnIn = numberInput(3, { min: 0, max: 90, step: 0.5, onInput: calc });
    const monthsIn = numberInput(18, { min: 3, max: 36, step: 1, onInput: calc });

    const statSlot = el('div');
    const chartSlot = el('div', { class: 'panel' });
    const tableSlot = el('div');
    let projection = [];

    const csvBtn = button('Download projection CSV', () => {
      if (!projection.length) return;
      const rows = projection.map((r) => [r.month, r.mrr.toFixed(2), r.arr.toFixed(2), r.cumulative.toFixed(2)]);
      downloadText(`${toCSV(rows, { headers: ['Month', 'MRR', 'Run-Rate ARR', 'Cumulative Revenue'] })}\n`, 'revenue-projection.csv', 'text/csv;charset=utf-8');
    }, { icon: 'download', size: 'sm' });

    function calc() {
      let mrr = Math.max(0, Number(startMrrIn.value) || 0);
      const netRate = ((Number(growthIn.value) || 0) - (Number(churnIn.value) || 0)) / 100;
      const months = Math.max(3, Math.min(36, Math.round(Number(monthsIn.value) || 12)));

      projection = [];
      let cumulative = 0;
      for (let m = 1; m <= months; m += 1) {
        if (m > 1) mrr = Math.max(0, mrr * (1 + netRate));
        cumulative += mrr;
        projection.push({ month: m, mrr, arr: mrr * 12, cumulative });
      }
      const end = projection[projection.length - 1];
      statSlot.replaceChildren(stats([
        ['Starting MRR', cur(projection[0].mrr)],
        [`Month ${months} MRR`, cur(end.mrr)],
        [`Month ${months} ARR`, cur(end.arr)],
        ['Net monthly growth', `${(netRate * 100).toFixed(1)}% (cum: ${cur(end.cumulative)})`],
      ]));
      chartSlot.innerHTML = revenueChartSvg(projection);
      tableSlot.replaceChildren(table(['Month', 'MRR', 'Annualized ARR', 'Cumulative Revenue'], projection.map((r) => [
        `Month ${r.month}`, cur(r.mrr), cur(r.arr), cur(r.cumulative),
      ])));
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Starting MRR ($)', startMrrIn), field('Monthly gross growth (%)', growthIn)),
        el('div', { class: 'grid-2' }, field('Monthly churn (%)', churnIn), field('Projection horizon (months)', monthsIn)),
        el('div', { class: 'toolbar' }, csvBtn)),
      statSlot,
      chartSlot,
      tableSlot,
    ));

    calc();
  },
};
