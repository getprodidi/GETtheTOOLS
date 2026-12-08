import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { field, numberInput, select, stack, stats, table, textInput } from '../ui.js';

export default {
  mount(root) {
    const state = { amount: 35, period: 'hourly', currency: '$', hoursPerWeek: 40, daysPerWeek: 5, weeksPerYear: 52, taxPct: 18 };

    const currIn = textInput(state.currency, { class: 'input input--num', onInput: () => { state.currency = currIn.value; render(); } });
    const amountIn = numberInput(state.amount, { min: 0, step: 0.01, onInput: () => { state.amount = Math.max(0, Number(amountIn.value) || 0); render(); } });
    const periodSel = select([
      ['hourly', 'Hourly'],
      ['daily', 'Daily'],
      ['weekly', 'Weekly'],
      ['biweekly', 'Bi-weekly (2 weeks)'],
      ['monthly', 'Monthly (annual / 12)'],
      ['annual', 'Annual'],
    ], state.period, (v) => { state.period = v; render(); });

    const hoursIn = numberInput(state.hoursPerWeek, { min: 1, max: 168, step: 0.5, onInput: () => { state.hoursPerWeek = Math.max(1, Number(hoursIn.value) || 40); render(); } });
    const daysIn = numberInput(state.daysPerWeek, { min: 1, max: 7, step: 1, onInput: () => { state.daysPerWeek = Math.min(7, Math.max(1, Number(daysIn.value) || 5)); render(); } });
    const weeksIn = numberInput(state.weeksPerYear, { min: 1, max: 52, step: 1, onInput: () => { state.weeksPerYear = Math.min(52, Math.max(1, Number(weeksIn.value) || 52)); render(); } });
    const taxIn = numberInput(state.taxPct, { min: 0, max: 80, step: 0.5, onInput: () => { state.taxPct = Math.min(80, Math.max(0, Number(taxIn.value) || 0)); render(); } });

    const statsSlot = el('div');
    const tableSlot = el('div');
    const fmt = (n) => `${state.currency}${formatNumber(n, 2)}`;

    function render() {
      const annualHours = state.hoursPerWeek * state.weeksPerYear;
      const hoursPerDay = state.hoursPerWeek / state.daysPerWeek;
      let annualGross = 0;

      if (state.period === 'hourly') annualGross = state.amount * annualHours;
      else if (state.period === 'daily') annualGross = state.amount * state.daysPerWeek * state.weeksPerYear;
      else if (state.period === 'weekly') annualGross = state.amount * state.weeksPerYear;
      else if (state.period === 'biweekly') annualGross = (state.amount / 2) * state.weeksPerYear;
      else if (state.period === 'monthly') annualGross = state.amount * 12;
      else annualGross = state.amount;

      const netFactor = 1 - state.taxPct / 100;
      const hourlyGross = annualHours ? annualGross / annualHours : 0;
      const rows = [
        ['Hourly', hourlyGross],
        ['Daily', hourlyGross * hoursPerDay],
        ['Weekly', annualGross / state.weeksPerYear],
        ['Bi-weekly', (annualGross / state.weeksPerYear) * 2],
        ['Monthly', annualGross / 12],
        ['Annual', annualGross],
      ];

      statsSlot.replaceChildren(stats([
        ['Annual gross', fmt(annualGross)],
        ['Annual net', fmt(annualGross * netFactor)],
        ['Monthly net', fmt((annualGross * netFactor) / 12)],
        ['Hourly gross', fmt(hourlyGross)],
      ]));

      tableSlot.replaceChildren(table(
        ['Period', 'Gross pay', `Net pay (-${state.taxPct}%)`],
        rows.map(([label, val]) => [label, fmt(val), fmt(val * netFactor)]),
      ));
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-3' },
          field('Pay amount', amountIn),
          field('Pay frequency', periodSel),
          field('Currency symbol', currIn)),
        el('div', { class: 'grid-2' },
          field('Hours per week', hoursIn),
          field('Work days per week', daysIn),
          field('Paid weeks per year', weeksIn),
          field('Estimated tax / deductions (%)', taxIn))),
      statsSlot,
      tableSlot,
    ));
    render();
  },
};
