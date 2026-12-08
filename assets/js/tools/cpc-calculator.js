import { el } from '../lib/dom.js';
import { copyField, field, numberInput, select, stack, stats, table } from '../ui.js';

const CURRENCIES = [['$', '$ (USD)'], ['€', '€ (EUR)'], ['£', '£ (GBP)'], ['¥', '¥ (JPY)'], ['Rp ', 'Rp (IDR)'], ['CHF ', 'CHF']];
const CLICKS = [100, 250, 500, 1000, 2500, 5000];

export default {
  mount(root) {
    let currency = '$';
    const money = (value, digits = 2) => `${currency}${(Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

    const currencySelect = select(CURRENCIES, currency, (value) => {
      currency = value;
      render();
    });
    const spendInput = numberInput(1200, { min: 0, step: 'any', onInput: render });
    const clicksInput = numberInput(480, { min: 0, step: 1, onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const formula = el('p', { class: 'field__hint' });
    const ladder = el('div');
    const cpcField = copyField('Cost per click');

    function render() {
      const spend = Number(spendInput.value);
      const clicks = Number(clicksInput.value);

      if (!Number.isFinite(spend) || !Number.isFinite(clicks) || spend < 0 || clicks <= 0) {
        status.textContent = 'Enter ad spend of zero or more and a click count above zero.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        formula.textContent = '';
        cpcField.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';

      const cpc = spend / clicks;
      const perHundred = cpc * 100;
      const perThousand = spend > 0 ? (clicks / spend) * 1000 : 0;

      cards.replaceChildren(stats([
        ['Cost per click', money(cpc, 4)],
        ['Cost per 100 clicks', money(perHundred)],
        [`Clicks per ${currency}1,000 spent`, perThousand.toLocaleString('en-US', { maximumFractionDigits: 0 })],
        ['Total clicks', clicks.toLocaleString('en-US')],
      ]));

      formula.textContent = `CPC = ${money(spend)} spend ÷ ${clicks.toLocaleString('en-US')} clicks = ${money(cpc, 4)} per click.`;
      cpcField.set(money(cpc, 4));

      ladder.replaceChildren(
        el('h2', { class: 'options__title' }, 'What other click volumes cost at this CPC'),
        table(['Clicks', 'Cost at this CPC'], CLICKS.map((count) => [count.toLocaleString('en-US'), money(count * cpc)])),
      );
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Currency', currencySelect),
        field('Ad spend', spendInput, 'Spend for the same period as the click count.')),
      field('Clicks', clicksInput),
      status,
      cards,
      formula,
      cpcField.el,
      ladder,
      el('p', { class: 'field__hint' }, 'Advertising platforms count clicks after their own invalid-traffic filtering, so a CPC built from platform totals can differ from one built from an exported report.'),
    ));
    render();
  },
};
