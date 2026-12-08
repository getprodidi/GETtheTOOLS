import { el } from '../lib/dom.js';
import { field, numberInput, segmented, stack, stats, table } from '../ui.js';

const cur = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default {
  mount(root) {
    let tab = 'roas';
    const tabSel = segmented('rc-tab', [
      ['roas', 'ROAS (Return on Ad Spend)'],
      ['markup', 'Markup <-> Margin'],
      ['revenue', 'Revenue Growth Projection'],
    ], tab, (v) => {
      tab = v;
      roasPane.hidden = v !== 'roas';
      markupPane.hidden = v !== 'markup';
      revPane.hidden = v !== 'revenue';
    }, { label: 'Calculator' });

    // 1. ROAS
    const adSpendIn = numberInput(2500, { min: 1, step: 50, onInput: calcRoas });
    const adRevIn = numberInput(11250, { min: 0, step: 100, onInput: calcRoas });
    const cogsPctIn = numberInput(40, { min: 0, max: 99, step: 1, onInput: calcRoas });
    const roasStat = el('div');

    function calcRoas() {
      const spend = Math.max(1, Number(adSpendIn.value) || 1);
      const rev = Math.max(0, Number(adRevIn.value) || 0);
      const marginRate = Math.max(0.01, (100 - (Number(cogsPctIn.value) || 0)) / 100);
      const roas = rev / spend;
      const acos = rev > 0 ? (spend / rev) * 100 : Infinity;
      const grossProfit = rev * marginRate - spend;
      const breakEvenRoas = 1 / marginRate;

      roasStat.replaceChildren(stats([
        ['ROAS multiple', `${roas.toFixed(2)}x`],
        ['Return (%)', `${(roas * 100).toFixed(0)}%`],
        ['ACOS (Spend / Rev)', Number.isFinite(acos) ? `${acos.toFixed(1)}%` : '-'],
        ['Net profit after spend', cur(grossProfit)],
        ['Break-even ROAS', `${breakEvenRoas.toFixed(2)}x`],
      ]));
    }

    const roasPane = el('div', { class: 'stack' },
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Campaign figures'),
        el('div', { class: 'grid-3' }, field('Ad spend ($)', adSpendIn), field('Attributed revenue ($)', adRevIn), field('Product COGS share (%)', cogsPctIn))),
      roasStat);

    // 2. Markup vs Margin
    const costIn = numberInput(45, { min: 0.01, step: 1, onInput: calcMarkup });
    const markupIn = numberInput(60, { min: 0, step: 1, onInput: calcMarkup });
    const markupStat = el('div');

    function calcMarkup() {
      const cost = Math.max(0.01, Number(costIn.value) || 1);
      const mk = Math.max(0, Number(markupIn.value) || 0);
      const price = cost * (1 + mk / 100);
      const profit = price - cost;
      const grossMargin = (profit / price) * 100;
      markupStat.replaceChildren(stats([
        ['Selling price', cur(price)],
        ['Gross profit / unit', cur(profit)],
        ['Markup % (of cost)', `${mk.toFixed(2)}%`],
        ['Gross margin % (of price)', `${grossMargin.toFixed(2)}%`],
      ]));
    }

    const markupPane = el('div', { class: 'stack' },
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Cost & Markup'),
        el('div', { class: 'grid-2' }, field('Unit cost ($)', costIn), field('Target markup (%)', markupIn))),
      markupStat);
    markupPane.hidden = true;

    // 3. Revenue Growth
    const startRevIn = numberInput(8000, { min: 0, step: 500, onInput: calcRev });
    const growthPctIn = numberInput(8, { min: -50, max: 100, step: 0.5, onInput: calcRev });
    const monthsIn = numberInput(12, { min: 1, max: 36, step: 1, onInput: calcRev });
    const revStat = el('div');
    const revTable = el('div');

    function calcRev() {
      let current = Math.max(0, Number(startRevIn.value) || 0);
      const g = (Number(growthPctIn.value) || 0) / 100;
      const months = Math.max(1, Math.min(36, Math.floor(Number(monthsIn.value) || 12)));
      let cumulative = 0;
      const rows = [];
      for (let m = 1; m <= months; m += 1) {
        cumulative += current;
        rows.push([`Month ${m}`, cur(current), cur(cumulative)]);
        current *= (1 + g);
      }
      revStat.replaceChildren(stats([
        ['Month 1 revenue', rows[0][1]],
        [`Month ${months} revenue`, rows[rows.length - 1][1]],
        [`${months}-month cumulative`, cur(cumulative)],
      ]));
      revTable.replaceChildren(table(['Month', 'Monthly revenue', 'Cumulative total'], rows));
    }

    const revPane = el('div', { class: 'stack' },
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Monthly compounding'),
        el('div', { class: 'grid-3' }, field('Starting monthly revenue ($)', startRevIn), field('Monthly growth (%)', growthPctIn), field('Months (1-36)', monthsIn))),
      revStat,
      revTable);
    revPane.hidden = true;

    root.append(stack(tabSel, roasPane, markupPane, revPane));
    calcRoas();
    calcMarkup();
    calcRev();
  },
};
