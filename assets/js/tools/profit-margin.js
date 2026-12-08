import { el } from '../lib/dom.js';
import { copyField, field, numberInput, notice, select, stack, stats, table } from '../ui.js';

const CURRENCIES = [['$', '$ (USD)'], ['€', '€ (EUR)'], ['£', '£ (GBP)'], ['¥', '¥ (JPY)'], ['Rp ', 'Rp (IDR)'], ['CHF ', 'CHF']];
const STEPS = [-0.1, -0.05, 0, 0.05, 0.1];

export default {
  mount(root) {
    let currency = '$';
    const money = (value) => `${currency}${(Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const currencySelect = select(CURRENCIES, currency, (value) => {
      currency = value;
      render();
    });
    const costInput = numberInput(28, { min: 0, step: 'any', onInput: render });
    const priceInput = numberInput(49, { min: 0, step: 'any', onInput: render });
    const unitsInput = numberInput(120, { min: 0, step: 1, onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const warning = el('div');
    const ladder = el('div');
    const marginField = copyField('Margin');
    const markupField = copyField('Markup');

    function render() {
      const cost = Number(costInput.value);
      const price = Number(priceInput.value);
      const units = Number(unitsInput.value);

      const invalid = [cost, price, units].some((value) => !Number.isFinite(value))
        || cost < 0 || price <= 0 || units < 0 || !Number.isInteger(units);
      if (invalid) {
        status.textContent = 'Enter a cost of zero or more, a selling price above zero, and a whole number of units.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        warning.replaceChildren();
        marginField.set('');
        markupField.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';

      const profit = price - cost;
      const margin = (profit / price) * 100;
      const markup = cost > 0 ? (profit / cost) * 100 : null;
      const costShare = (cost / price) * 100;
      const total = profit * units;

      cards.replaceChildren(stats([
        ['Profit per unit', money(profit)],
        ['Profit on all units', money(total)],
        ['Margin', `${margin.toFixed(2)}%`],
        ['Markup', markup === null ? 'Not defined' : `${markup.toFixed(2)}%`],
        ['Cost share of price', `${costShare.toFixed(1)}%`],
      ]));

      marginField.set(`${margin.toFixed(2)}%`);
      markupField.set(markup === null ? '' : `${markup.toFixed(2)}%`);

      warning.replaceChildren(profit < 0
        ? notice('The selling price is below the cost, so every sale loses money. The margin and markup are negative on purpose, not an input error.', 'warn')
        : '');

      ladder.replaceChildren(
        el('h2', { class: 'options__title' }, 'Margin at nearby prices'),
        table(['Price', 'Profit per unit', 'Margin'], STEPS.map((step) => {
          const candidate = price * (1 + step);
          const unitProfit = candidate - cost;
          const unitMargin = (unitProfit / candidate) * 100;
          return [
            `${money(candidate)}${step === 0 ? ' (current)' : ''}`,
            `${unitProfit < 0 ? '−' : ''}${money(Math.abs(unitProfit))}`,
            `${unitMargin.toFixed(1)}%`,
          ];
        })),
      );
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Currency', currencySelect),
        field('Units sold', unitsInput)),
      el('div', { class: 'grid-2' },
        field('Cost per unit', costInput, 'What you pay to make or buy one unit.'),
        field('Selling price per unit', priceInput)),
      status,
      cards,
      marginField.el,
      markupField.el,
      warning,
      ladder,
      el('p', { class: 'field__hint' }, 'Margin is profit divided by the selling price. Markup is profit divided by the cost. A 50% markup is a 33.3% margin, so the two numbers never match.'),
    ));
    render();
  },
};
