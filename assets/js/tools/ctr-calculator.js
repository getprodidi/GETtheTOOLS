import { el } from '../lib/dom.js';
import { copyField, field, numberInput, stack, stats, table } from '../ui.js';

const LADDER = [0.5, 1, 2, 3, 5, 10];

export default {
  mount(root) {
    const impressionsInput = numberInput(180000, { min: 0, step: 1, onInput: render });
    const clicksInput = numberInput(2160, { min: 0, step: 1, onInput: render });
    const targetInput = numberInput(2, { min: 0, max: 100, step: 'any', onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const formula = el('p', { class: 'field__hint' });
    const ladder = el('div');
    const ctrField = copyField('Click-through rate');

    function render() {
      const impressions = Number(impressionsInput.value);
      const clicks = Number(clicksInput.value);
      const target = Number(targetInput.value);

      const invalid = [impressions, clicks, target].some((value) => !Number.isFinite(value))
        || impressions <= 0 || clicks < 0 || target < 0 || target > 100;
      if (invalid) {
        status.textContent = 'Enter an impression count above zero, clicks of zero or more, and a target rate between 0% and 100%.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        formula.textContent = '';
        ctrField.set('');
        return;
      }

      if (clicks > impressions) {
        status.textContent = 'Clicks cannot be more than impressions. Check which figure is which.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        formula.textContent = '';
        ctrField.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';

      const ctr = (clicks / impressions) * 100;
      const perThousand = (clicks / impressions) * 1000;
      const perClick = clicks > 0 ? impressions / clicks : null;
      const targetClicks = Math.ceil((impressions * target) / 100);
      const gap = targetClicks - clicks;

      cards.replaceChildren(stats([
        ['Click-through rate', `${ctr.toFixed(2)}%`],
        ['Clicks per 1,000 impressions', perThousand.toFixed(1)],
        ['Impressions per click', perClick ? perClick.toLocaleString('en-US', { maximumFractionDigits: 0 }) : 'No clicks yet'],
        ['Clicks at target', targetClicks.toLocaleString('en-US')],
        ['Gap to target', gap > 0 ? `${gap.toLocaleString('en-US')} more` : gap === 0 ? 'On target' : `${Math.abs(gap).toLocaleString('en-US')} above`],
      ]));

      formula.textContent = `CTR = ${clicks.toLocaleString('en-US')} clicks ÷ ${impressions.toLocaleString('en-US')} impressions × 100 = ${ctr.toFixed(2)}%. At ${target}% the same impressions would produce ${targetClicks.toLocaleString('en-US')} clicks.`;
      ctrField.set(`${ctr.toFixed(2)}%`);

      ladder.replaceChildren(
        el('h2', { class: 'options__title' }, 'Clicks at other rates for these impressions'),
        table(['Rate', 'Clicks', 'Change from today'], LADDER.map((percent) => {
          const needed = Math.round((impressions * percent) / 100);
          const change = needed - clicks;
          return [`${percent}%`, needed.toLocaleString('en-US'), change === 0 ? 'None' : `${change > 0 ? '+' : '−'}${Math.abs(change).toLocaleString('en-US')}`];
        })),
      );
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Impressions', impressionsInput),
        field('Clicks', clicksInput)),
      field('Target click-through rate (%)', targetInput),
      status,
      cards,
      formula,
      ctrField.el,
      ladder,
      el('p', { class: 'field__hint' }, 'Rates are rounded to two decimals for display. A click rate on a small number of impressions can move a lot from one day to the next.'),
    ));
    render();
  },
};
