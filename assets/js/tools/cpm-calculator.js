import { el } from '../lib/dom.js';
import { copyField, field, numberInput, select, stack, stats, table } from '../ui.js';

const CURRENCIES = [['$', '$ (USD)'], ['€', '€ (EUR)'], ['£', '£ (GBP)'], ['¥', '¥ (JPY)'], ['Rp ', 'Rp (IDR)'], ['CHF ', 'CHF']];
const BUDGETS = [100, 250, 500, 1000, 2500, 5000];

export default {
  mount(root) {
    let currency = '$';
    const money = (value, digits = 2) => `${currency}${(Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

    const currencySelect = select(CURRENCIES, currency, (value) => {
      currency = value;
      render();
    });
    const spendInput = numberInput(800, { min: 0, step: 'any', onInput: render });
    const impressionsInput = numberInput(250000, { min: 0, step: 1, onInput: render });
    const frequencyInput = numberInput(2, { min: 1, step: 'any', onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const formula = el('p', { class: 'field__hint' });
    const ladder = el('div');
    const cpmField = copyField('CPM');

    function render() {
      const spend = Number(spendInput.value);
      const impressions = Number(impressionsInput.value);
      const frequency = Number(frequencyInput.value);

      if (!Number.isFinite(spend) || !Number.isFinite(impressions) || !Number.isFinite(frequency)
        || spend < 0 || impressions <= 0 || frequency < 1) {
        status.textContent = 'Enter ad spend of zero or more, an impression count above zero, and a frequency of at least 1.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        formula.textContent = '';
        cpmField.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';

      const cpm = (spend / impressions) * 1000;
      const perImpression = spend / impressions;
      const reach = impressions / frequency;
      const perReach = reach > 0 ? spend / reach : 0;

      cards.replaceChildren(stats([
        ['CPM', money(cpm)],
        ['Cost per impression', money(perImpression, 5)],
        ['Estimated reach', reach.toLocaleString('en-US', { maximumFractionDigits: 0 })],
        ['Cost per person reached', money(perReach, 4)],
      ]));

      formula.textContent = `CPM = ${money(spend)} spend ÷ ${impressions.toLocaleString('en-US')} impressions × 1,000 = ${money(cpm)}. Reach assumes each person sees the ad ${frequency.toLocaleString('en-US', { maximumFractionDigits: 2 })} times on average.`;
      cpmField.set(money(cpm));

      ladder.replaceChildren(
        el('h2', { class: 'options__title' }, `Impressions for other budgets at this CPM`),
        table(['Budget', 'Impressions'], BUDGETS.map((budget) => [money(budget, 0), cpm > 0 ? Math.round((budget / cpm) * 1000).toLocaleString('en-US') : '0'])),
      );
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Currency', currencySelect),
        field('Ad spend', spendInput)),
      el('div', { class: 'grid-2' },
        field('Impressions', impressionsInput),
        field('Average frequency', frequencyInput, 'How many times one person sees the ad. Use 1 when unknown.')),
      status,
      cards,
      formula,
      cpmField.el,
      ladder,
      el('p', { class: 'field__hint' }, 'Reach here is impressions divided by frequency, not a number reported by an ad platform. Platforms deduplicate people differently, so their reach figure will differ.'),
    ));
    render();
  },
};
