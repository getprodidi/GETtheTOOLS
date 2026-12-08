import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { copyField, field, notice, numberInput, select, stack, stats } from '../ui.js';

const percent = (fraction) => `${(fraction * 100).toFixed(2)}%`;

export default {
  mount(root) {
    const startInput = numberInput(1000, { min: 0.01, step: 'any', onInput: render });
    const endInput = numberInput(2000, { min: 0, step: 'any', onInput: render });
    const periodInput = numberInput(5, { min: 0.01, step: 'any', onInput: render });
    const unitSelect = select([['years', 'Years'], ['months', 'Months']], 'years', render);

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const figures = el('div');
    const headline = copyField('Compound annual growth rate');
    const noteSlot = el('div');

    function render() {
      const start = Number(startInput.value);
      const end = Number(endInput.value);
      const period = Number(periodInput.value);
      noteSlot.replaceChildren();

      if (!Number.isFinite(start) || start <= 0) {
        status.textContent = 'Enter a starting value above zero.';
        status.className = 'tool-status is-error';
        figures.replaceChildren();
        headline.set('');
        return;
      }
      if (!Number.isFinite(end) || end < 0) {
        status.textContent = 'Enter an ending value of zero or more.';
        status.className = 'tool-status is-error';
        figures.replaceChildren();
        headline.set('');
        return;
      }
      if (!Number.isFinite(period) || period <= 0) {
        status.textContent = 'Enter a period above zero.';
        status.className = 'tool-status is-error';
        figures.replaceChildren();
        headline.set('');
        return;
      }

      const years = unitSelect.value === 'months' ? period / 12 : period;
      const cagr = end === 0 ? -1 : (end / start) ** (1 / years) - 1;
      const multiple = end / start;
      const growth = multiple - 1;
      const doubling = cagr > 0 ? Math.log(2) / Math.log(1 + cagr) : NaN;

      if (!Number.isFinite(cagr)) {
        status.textContent = 'These values give a rate too large to show. Check the period and the values.';
        status.className = 'tool-status is-error';
        figures.replaceChildren();
        headline.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';
      headline.set(`${percent(cagr)} a year`);
      figures.replaceChildren(stats([
        ['Total growth', percent(growth)],
        ['Multiple', `${multiple.toFixed(3)}×`],
        ['Period', `${formatNumber(Number(years.toFixed(4)), 4)} years`],
        ['Years to double', Number.isFinite(doubling) ? formatNumber(Number(doubling.toFixed(2)), 2) : 'Not at this rate'],
      ]));

      if (end === 0) {
        noteSlot.append(notice('An ending value of zero gives a loss of 100 percent, whatever the period, so the yearly rate is minus 100 percent.', 'info'));
      } else if (cagr < 0) {
        noteSlot.append(notice('The ending value is below the starting value, so the yearly rate is negative.', 'info'));
      } else {
        noteSlot.append(notice('CAGR is the steady rate that would produce the same end value. It does not describe the path: the actual years may have gone up and down more than this.', 'info'));
      }
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Starting value', startInput),
        field('Ending value', endInput)),
      el('div', { class: 'grid-2' },
        field('Period', periodInput, 'Decimals are allowed; 2.5 years is 30 months.'),
        field('Period unit', unitSelect)),
      status,
      headline.el,
      figures,
      noteSlot,
    ));
    render();
  },
};
