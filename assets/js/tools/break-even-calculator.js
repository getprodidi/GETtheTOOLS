import { el } from '../lib/dom.js';
import { copyField, field, numberInput, select, stack, stats, table } from '../ui.js';

const CURRENCIES = [['$', '$ (USD)'], ['€', '€ (EUR)'], ['£', '£ (GBP)'], ['¥', '¥ (JPY)'], ['Rp ', 'Rp (IDR)'], ['CHF ', 'CHF']];

export default {
  mount(root) {
    let currency = '$';
    const money = (value) => `${currency}${(Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const count = (value) => (Number(value) || 0).toLocaleString('en-US', { maximumFractionDigits: 1 });

    const currencySelect = select(CURRENCIES, currency, (value) => {
      currency = value;
      render();
    });
    const fixedInput = numberInput(10000, { min: 0, step: 'any', onInput: render });
    const priceInput = numberInput(45, { min: 0, step: 'any', onInput: render });
    const variableInput = numberInput(25, { min: 0, step: 'any', onInput: render });
    const targetInput = numberInput(0, { min: 0, step: 'any', onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const hint = el('p', { class: 'field__hint' });
    const ladder = el('div');
    const unitsField = copyField('Break-even units');
    const revenueField = copyField('Break-even revenue');

    function render() {
      const fixed = Number(fixedInput.value);
      const price = Number(priceInput.value);
      const variable = Number(variableInput.value);
      const target = Number(targetInput.value);

      const invalid = [fixed, price, variable, target].some((value) => !Number.isFinite(value))
        || fixed < 0 || price <= 0 || variable < 0 || target < 0;
      if (invalid) {
        status.textContent = 'Enter non-negative fixed costs and variable cost, a price above zero, and a target profit of zero or more.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        hint.textContent = '';
        unitsField.set('');
        revenueField.set('');
        return;
      }

      if (price <= variable) {
        status.textContent = 'The price must be higher than the variable cost per unit. With this price every sale loses money, so there is no break-even point.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        hint.textContent = '';
        unitsField.set('');
        revenueField.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';

      const contribution = price - variable;
      const ratio = (contribution / price) * 100;
      const exact = fixed / contribution;
      const whole = Math.ceil(exact);
      const revenue = whole * price;
      const targetUnits = Math.ceil((fixed + target) / contribution);

      cards.replaceChildren(stats([
        ['Break-even units', count(whole)],
        ['Break-even revenue', money(revenue)],
        ['Contribution per unit', money(contribution)],
        ['Contribution margin', `${ratio.toFixed(1)}%`],
        ['Units for target profit', count(targetUnits)],
      ]));

      hint.textContent = Number.isInteger(exact)
        ? `Fixed costs of ${money(fixed)} divide exactly into ${count(exact)} units at ${money(contribution)} each.`
        : `Fixed costs of ${money(fixed)} divide into ${exact.toLocaleString('en-US', { maximumFractionDigits: 2 })} units. You cannot sell part of a unit, so ${count(whole)} units covers the costs.`;

      unitsField.set(count(whole));
      revenueField.set(money(revenue));

      const steps = [0.5, 0.75, 1, 1.5, 2];
      ladder.replaceChildren(
        el('h2', { class: 'options__title' }, 'Profit around the break-even point'),
        table(['Units', 'Revenue', 'Total costs', 'Profit'], steps.map((factor) => {
          const sold = Math.round(whole * factor);
          const sales = sold * price;
          const costs = fixed + sold * variable;
          return [
            count(sold),
            money(sales),
            money(costs),
            `${sales - costs < 0 ? '−' : ''}${money(Math.abs(sales - costs))}`,
          ];
        })),
      );
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Currency', currencySelect),
        field('Fixed costs per period', fixedInput, 'Rent, salaries and other costs that do not change with sales.')),
      el('div', { class: 'grid-2' },
        field('Price per unit', priceInput),
        field('Variable cost per unit', variableInput, 'Materials, packing and fees per sale.')),
      field('Target profit for the period', targetInput, 'Zero finds the break-even point.'),
      status,
      cards,
      hint,
      unitsField.el,
      revenueField.el,
      ladder,
    ));
    render();
  },
};
