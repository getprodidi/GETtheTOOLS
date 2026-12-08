import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { loan } from '../lib/finance.js';
import { button, downloadText, field, numberInput, stack, stats, table } from '../ui.js';

const money = (value) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default {
  mount(root) {
    const amountInput = numberInput(250000, { min: 1, step: 'any', onInput: render });
    const aprInput = numberInput(6.5, { min: 0, max: 100, step: 'any', onInput: render });
    const yearsInput = numberInput(30, { min: 0, max: 50, step: 1, onInput: render });
    const monthsInput = numberInput(0, { min: 0, max: 11, step: 1, onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const scheduleHost = el('div');
    let lastResult = null;

    const csvButton = button('Download schedule (CSV)', () => {
      if (!lastResult) return;
      const headers = ['Year', 'Months', 'Principal', 'Interest', 'Remaining balance'];
      const rows = lastResult.schedule.map((row) => [
        row.year, row.months, row.principal.toFixed(2), row.interest.toFixed(2), row.balance.toFixed(2),
      ]);
      downloadText(toCSV(rows, { headers }), 'loan-schedule.csv', 'text/csv;charset=utf-8');
    }, { icon: 'download' });

    function render() {
      const amount = Number(amountInput.value);
      const apr = Number(aprInput.value);
      const years = Math.max(0, Math.round(Number(yearsInput.value) || 0));
      const months = Math.max(0, Math.round(Number(monthsInput.value) || 0));

      if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(apr) || apr < 0 || years * 12 + months <= 0) {
        status.textContent = 'Enter a positive loan amount, a non-negative interest rate, and a term of at least 1 month.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        scheduleHost.replaceChildren();
        csvButton.disabled = true;
        lastResult = null;
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';
      const result = loan({ amount, apr, years, months });
      lastResult = result;
      csvButton.disabled = false;

      cards.replaceChildren(stats([
        ['Monthly payment', money(result.payment)],
        ['Total paid', money(result.totalPaid)],
        ['Total interest', money(result.interest)],
        ['Payments', `${result.months} months`],
      ]));

      scheduleHost.replaceChildren(
        el('h3', { class: 'options__title', style: { marginBottom: '8px' } }, 'Yearly amortization schedule'),
        table(['Year', 'Months', 'Principal paid', 'Interest paid', 'Remaining balance'],
          result.schedule.map((row) => [
            row.year,
            row.months,
            money(row.principal),
            money(row.interest),
            money(row.balance),
          ])));
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Loan amount', amountInput),
        field('Annual interest rate (APR %)', aprInput),
        field('Term (years)', yearsInput),
        field('Additional months', monthsInput)),
      status,
      cards,
      el('div', { class: 'toolbar' }, csvButton),
      scheduleHost,
    ));
    render();
  },
};
