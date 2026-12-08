import { el } from '../lib/dom.js';
import { copyField, field, numberInput, stack, stats, table } from '../ui.js';

const LADDER = [0.5, 1, 2, 3, 5, 10];

export default {
  mount(root) {
    const visitorsInput = numberInput(4200, { min: 0, step: 1, onInput: render });
    const conversionsInput = numberInput(126, { min: 0, step: 1, onInput: render });
    const targetInput = numberInput(3, { min: 0, max: 100, step: 'any', onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const formula = el('p', { class: 'field__hint' });
    const ladder = el('div');
    const rateField = copyField('Conversion rate');

    function render() {
      const visitors = Number(visitorsInput.value);
      const conversions = Number(conversionsInput.value);
      const target = Number(targetInput.value);

      const invalid = [visitors, conversions, target].some((value) => !Number.isFinite(value))
        || visitors <= 0 || conversions < 0 || target < 0 || target > 100;
      if (invalid) {
        status.textContent = 'Enter a visitor count above zero, conversions of zero or more, and a target rate between 0% and 100%.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        formula.textContent = '';
        rateField.set('');
        return;
      }

      if (conversions > visitors) {
        status.textContent = 'Conversions cannot be more than visitors. Check which figure is which.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        formula.textContent = '';
        rateField.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';

      const rate = (conversions / visitors) * 100;
      const perConversion = conversions > 0 ? visitors / conversions : null;
      const targetClicks = Math.ceil((visitors * target) / 100);
      const gap = targetClicks - conversions;

      cards.replaceChildren(stats([
        ['Conversion rate', `${rate.toFixed(2)}%`],
        ['Visitors per conversion', perConversion ? perConversion.toLocaleString('en-US', { maximumFractionDigits: 1 }) : 'No conversions yet'],
        ['Conversions at target', targetClicks.toLocaleString('en-US')],
        ['Gap to target', gap > 0 ? `${gap.toLocaleString('en-US')} more` : gap === 0 ? 'On target' : `${Math.abs(gap).toLocaleString('en-US')} above`],
      ]));

      formula.textContent = `Conversion rate = ${conversions.toLocaleString('en-US')} conversions ÷ ${visitors.toLocaleString('en-US')} visitors × 100 = ${rate.toFixed(2)}%. At ${target}% the same traffic would produce ${targetClicks.toLocaleString('en-US')} conversions.`;
      rateField.set(`${rate.toFixed(2)}%`);

      ladder.replaceChildren(
        el('h2', { class: 'options__title' }, 'Conversions at other rates for this traffic'),
        table(['Rate', 'Conversions', 'Change from today'], LADDER.map((percent) => {
          const needed = Math.round((visitors * percent) / 100);
          const change = needed - conversions;
          return [`${percent}%`, needed.toLocaleString('en-US'), change === 0 ? 'None' : `${change > 0 ? '+' : '−'}${Math.abs(change).toLocaleString('en-US')}`];
        })),
      );
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Visitors or sessions', visitorsInput),
        field('Conversions', conversionsInput, 'Orders, sign-ups, leads or any completed action.')),
      field('Target conversion rate (%)', targetInput),
      status,
      cards,
      formula,
      rateField.el,
      ladder,
    ));
    render();
  },
};
