import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { field, notice, numberInput, segmented, stack, stats, table, textInput } from '../ui.js';

export default {
  mount(root) {
    const state = { mode: 'price', currency: '$', cost: 24, second: 40, feePct: 0, qty: 1 };

    const currIn = textInput(state.currency, { class: 'input input--num', placeholder: '$', onInput: () => { state.currency = currIn.value; render(); } });
    const costIn = numberInput(state.cost, { min: 0, step: 0.01, onInput: () => { state.cost = Math.max(0, Number(costIn.value) || 0); render(); } });
    const secIn = numberInput(state.second, { min: 0, step: 0.01, onInput: () => { state.second = Math.max(0, Number(secIn.value) || 0); render(); } });
    const feeIn = numberInput(state.feePct, { min: 0, max: 99, step: 0.1, onInput: () => { state.feePct = Math.max(0, Number(feeIn.value) || 0); render(); } });
    const qtyIn = numberInput(state.qty, { min: 1, step: 1, onInput: () => { state.qty = Math.max(1, Math.round(Number(qtyIn.value) || 1)); render(); } });

    const secondLabel = el('span', { class: 'field__label' }, 'Selling price per unit');
    const secField = el('label', { class: 'field' }, secondLabel, secIn);
    const statsSlot = el('div');
    const warnSlot = el('div');
    const tableSlot = el('div');

    const modeSeg = segmented('pm-mode', [
      ['price', 'Cost + Selling price'],
      ['margin', 'Cost + Target margin %'],
      ['markup', 'Cost + Target markup %'],
    ], state.mode, (m) => {
      state.mode = m;
      secondLabel.textContent = m === 'price' ? 'Selling price per unit' : m === 'margin' ? 'Target profit margin (%)' : 'Target markup (%)';
      render();
    }, { label: 'Solve for' });

    const fmtMoney = (n) => `${state.currency}${formatNumber(n, 2)}`;

    function render() {
      warnSlot.replaceChildren();
      const feeRate = state.feePct / 100;
      let price = 0;

      if (state.mode === 'price') {
        price = state.second;
      } else if (state.mode === 'margin') {
        const m = state.second / 100;
        if (m + feeRate >= 1) {
          warnSlot.replaceChildren(notice('Target margin plus fee percentage cannot reach 100% or more.', 'error'));
          statsSlot.replaceChildren();
          tableSlot.replaceChildren();
          return;
        }
        price = state.cost / (1 - m - feeRate);
      } else {
        const netRevenueNeeded = state.cost * (1 + state.second / 100);
        if (feeRate >= 1) {
          warnSlot.replaceChildren(notice('Fee percentage must be below 100%.', 'error'));
          return;
        }
        price = netRevenueNeeded / (1 - feeRate);
      }

      const feeAmt = price * feeRate;
      const profitUnit = price - state.cost - feeAmt;
      const marginPct = price > 0 ? (profitUnit / price) * 100 : 0;
      const markupPct = state.cost > 0 ? (profitUnit / state.cost) * 100 : 0;

      statsSlot.replaceChildren(stats([
        ['Selling price', fmtMoney(price)],
        ['Profit per unit', fmtMoney(profitUnit)],
        ['Gross margin', `${marginPct.toFixed(2)}%`],
        ['Markup', `${markupPct.toFixed(2)}%`],
        [`Total profit (${state.qty}×)`, fmtMoney(profitUnit * state.qty)],
      ]));

      const ladder = [10, 20, 25, 30, 40, 50].filter((m) => m / 100 + feeRate < 1);
      tableSlot.replaceChildren(table(
        ['Target margin', 'Selling price', 'Markup', 'Net profit / unit'],
        ladder.map((m) => {
          const p = state.cost / (1 - m / 100 - feeRate);
          const pr = p - state.cost - p * feeRate;
          const mk = state.cost > 0 ? (pr / state.cost) * 100 : 0;
          return [`${m}%`, fmtMoney(p), `${mk.toFixed(1)}%`, fmtMoney(pr)];
        }),
      ));
    }

    root.append(stack(
      modeSeg,
      el('div', { class: 'options' },
        el('div', { class: 'grid-3' },
          field('Unit cost (COGS)', costIn),
          secField,
          field('Currency symbol', currIn)),
        el('div', { class: 'grid-2' },
          field('Fee / commission (%)', feeIn),
          field('Quantity (units)', qtyIn))),
      warnSlot,
      statsSlot,
      field('Margin reference ladder (at same unit cost)', tableSlot),
    ));
    render();
  },
};
