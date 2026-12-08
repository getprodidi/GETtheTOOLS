import { el } from '../lib/dom.js';
import { inflationImpact, roiMetrics, simpleInterest, sipFutureValue } from '../lib/calc.js';
import { field, numberInput, segmented, stack, stats } from '../ui.js';

const cur = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default {
  mount(root) {
    let mode = 'sip';
    const modeSel = segmented('inv-mode', [
      ['sip', 'SIP / Monthly Savings'],
      ['simple', 'Simple Interest'],
      ['inflation', 'Inflation & Rule of 72'],
      ['roi', 'ROI & Annualized Return'],
    ], mode, (v) => { mode = v; syncPanes(); render(); }, { label: 'Calculator' });

    const pIn = numberInput(500, { min: 0, step: 50, onInput: render });
    const rIn = numberInput(8.5, { min: -50, max: 200, step: 0.25, onInput: render });
    const yIn = numberInput(10, { min: 0.5, max: 80, step: 0.5, onInput: render });
    const retIn = numberInput(18500, { min: 0, step: 100, onInput: render });

    const pWrap = field('Monthly SIP / Principal / Invested ($)', pIn);
    const rWrap = field('Annual rate (%)', rIn);
    const yWrap = field('Duration (years)', yIn);
    const retWrap = field('Final returned value ($)', retIn);
    const statSlot = el('div');

    function syncPanes() {
      rWrap.hidden = mode === 'roi';
      retWrap.hidden = mode !== 'roi';
    }

    function render() {
      const p = Math.max(0, Number(pIn.value) || 0);
      const r = Number(rIn.value) || 0;
      const y = Math.max(0.1, Number(yIn.value) || 1);
      const ret = Math.max(0, Number(retIn.value) || 0);

      if (mode === 'sip') {
        const s = sipFutureValue({ monthly: p, annualRatePct: r, years: y });
        statSlot.replaceChildren(stats([
          ['Total contributed', cur(s.invested)],
          ['Estimated value', cur(s.futureValue)],
          ['Total gain', cur(s.gain)],
          ['Months', String(s.months)],
        ]));
      } else if (mode === 'simple') {
        const si = simpleInterest({ principal: p, ratePct: r, years: y });
        statSlot.replaceChildren(stats([
          ['Principal', cur(si.principal)],
          ['Simple interest', cur(si.interest)],
          ['Final amount', cur(si.total)],
        ]));
      } else if (mode === 'inflation') {
        const inf = inflationImpact({ amount: p, annualRatePct: r, years: y });
        const dbl = r > 0 ? `${(72 / r).toFixed(1)} years` : '-';
        statSlot.replaceChildren(stats([
          ['Future equivalent cost', cur(inf.futureCost)],
          ['Future buying power today', cur(inf.purchasingPowerToday)],
          ['Rule of 72 doubling time', dbl],
        ]));
      } else {
        if (p <= 0) {
          statSlot.replaceChildren(stats([['Status', 'Invested amount must exceed 0']]));
          return;
        }
        const m = roiMetrics({ invested: p, returned: ret, years: y });
        statSlot.replaceChildren(stats([
          ['Net profit / loss', cur(m.net)],
          ['Total ROI', `${m.totalPct.toFixed(2)}%`],
          ['Annualized CAGR', Number.isFinite(m.annualizedPct) ? `${m.annualizedPct.toFixed(2)}%` : '-'],
        ]));
      }
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Investment & finance metrics'),
        modeSel,
        el('div', { class: 'grid-2' }, pWrap, rWrap, yWrap, retWrap)),
      statSlot,
    ));
    syncPanes();
    render();
  },
};
