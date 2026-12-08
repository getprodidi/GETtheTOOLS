import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { compound } from '../lib/finance.js';
import { button, downloadText, field, numberInput, select, stack, stats, table } from '../ui.js';

const money = (value) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default {
  mount(root) {
    let perYear = 12;
    let compoundPerYear = 12;

    const principalInput = numberInput(10000, { min: 0, step: 'any', onInput: render });
    const rateInput = numberInput(6, { min: 0, max: 100, step: 'any', onInput: render });
    const yearsInput = numberInput(10, { min: 0.5, max: 100, step: 'any', onInput: render });
    const depositsInput = numberInput(200, { min: 0, step: 'any', onInput: render });
    const depositFreq = select([['12', 'Monthly'], ['4', 'Quarterly'], ['1', 'Yearly']], '12', (v) => {
      perYear = Number(v);
      render();
    });
    const compoundFreq = select([['365', 'Daily'], ['12', 'Monthly'], ['4', 'Quarterly'], ['1', 'Yearly']], '12', (v) => {
      compoundPerYear = Number(v);
      render();
    });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const tableHost = el('div');
    let lastResult = null;

    const csvButton = button('Download growth table (CSV)', () => {
      if (!lastResult) return;
      const headers = ['Year', 'Total contributed', 'Interest earned', 'Balance'];
      const rows = lastResult.growth.map((row) => [
        row.year,
        row.deposits.toFixed(2),
        (row.balance - row.deposits).toFixed(2),
        row.balance.toFixed(2),
      ]);
      downloadText(toCSV(rows, { headers }), 'compound-interest.csv', 'text/csv;charset=utf-8');
    }, { icon: 'download' });

    function render() {
      const principal = Number(principalInput.value);
      const rate = Number(rateInput.value);
      const years = Number(yearsInput.value);
      const deposits = Number(depositsInput.value) || 0;

      if (!Number.isFinite(principal) || principal < 0 || !Number.isFinite(rate) || rate < 0 || !Number.isFinite(years) || years <= 0 || years > 100 || deposits < 0) {
        status.textContent = 'Enter non-negative amounts, a non-negative rate, and a duration between 0 and 100 years.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        tableHost.replaceChildren();
        csvButton.disabled = true;
        lastResult = null;
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';
      const result = compound({ principal, rate, years, deposits, perYear, compoundPerYear });
      lastResult = result;
      csvButton.disabled = false;

      cards.replaceChildren(stats([
        ['Final balance', money(result.balance)],
        ['Total contributed', money(result.contributed)],
        ['Interest earned', money(result.interest)],
      ]));

      const rows = result.growth.map((row) => [
        row.year,
        money(row.deposits),
        money(Math.max(0, row.balance - row.deposits)),
        money(row.balance),
      ]);
      tableHost.replaceChildren(
        el('h3', { class: 'options__title', style: { marginBottom: '8px' } }, 'Yearly growth'),
        table(['Year', 'Total contributed', 'Interest earned', 'Balance'], rows));
    }

    root.append(stack(
      el('div', { class: 'grid-3' },
        field('Starting balance', principalInput),
        field('Annual interest rate (%)', rateInput),
        field('Years', yearsInput),
        field('Regular contribution', depositsInput),
        field('Contribution frequency', depositFreq),
        field('Compounding frequency', compoundFreq)),
      status,
      cards,
      el('div', { class: 'toolbar' }, csvButton),
      tableHost,
    ));
    render();
  },
};
