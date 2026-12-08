import { el } from '../lib/dom.js';
import { copyField, field, numberInput, select, stack, stats, table } from '../ui.js';

const CURRENCIES = [['$', '$ (USD)'], ['€', '€ (EUR)'], ['£', '£ (GBP)'], ['¥', '¥ (JPY)'], ['Rp ', 'Rp (IDR)'], ['CHF ', 'CHF']];
const LADDER = [2, 5, 7.5, 10, 12.5, 15, 20];

export default {
  mount(root) {
    let currency = '$';
    const money = (value) => `${currency}${(Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const currencySelect = select(CURRENCIES, currency, (value) => {
      currency = value;
      render();
    });
    const saleInput = numberInput(2500, { min: 0, step: 'any', onInput: render });
    const rateInput = numberInput(8, { min: 0, max: 100, step: 'any', onInput: render });
    const dealsInput = numberInput(6, { min: 0, step: 1, onInput: render });
    const baseInput = numberInput(0, { min: 0, step: 'any', onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const ladder = el('div');
    const commissionField = copyField('Total commission');
    const earningsField = copyField('Total earnings');

    function render() {
      const sale = Number(saleInput.value);
      const rate = Number(rateInput.value);
      const deals = Number(dealsInput.value);
      const base = Number(baseInput.value);

      const invalid = [sale, rate, deals, base].some((value) => !Number.isFinite(value))
        || sale < 0 || rate < 0 || rate > 100 || deals < 0 || !Number.isInteger(deals) || base < 0;
      if (invalid) {
        status.textContent = 'Enter a non-negative sale value, a commission rate from 0% to 100%, a whole number of sales and a base pay of zero or more.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        commissionField.set('');
        earningsField.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';

      const perSale = (sale * rate) / 100;
      const totalSales = sale * deals;
      const totalCommission = perSale * deals;
      const earnings = base + totalCommission;
      const effective = totalSales > 0 ? (totalCommission / totalSales) * 100 : 0;

      cards.replaceChildren(stats([
        ['Commission per sale', money(perSale)],
        ['Total commission', money(totalCommission)],
        ['Total sales value', money(totalSales)],
        ['Total earnings', money(earnings)],
        ['Effective rate on sales', `${effective.toFixed(2)}%`],
      ]));

      commissionField.set(money(totalCommission));
      earningsField.set(money(earnings));

      ladder.replaceChildren(
        el('h2', { class: 'options__title' }, `Commission at other rates on ${money(totalSales)} in sales`),
        table(['Rate', 'Commission', 'Earnings with base pay'], LADDER.map((percent) => {
          const commission = (totalSales * percent) / 100;
          return [`${percent}%`, money(commission), money(base + commission)];
        })),
      );
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Currency', currencySelect),
        field('Base pay for the period', baseInput, 'Salary or retainer that is paid whatever you sell.')),
      el('div', { class: 'grid-3' },
        field('Sale value per deal', saleInput),
        field('Commission rate (%)', rateInput),
        field('Number of sales', dealsInput)),
      status,
      cards,
      commissionField.el,
      earningsField.el,
      ladder,
    ));
    render();
  },
};
