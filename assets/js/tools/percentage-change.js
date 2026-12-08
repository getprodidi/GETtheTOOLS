import { el } from '../lib/dom.js';
import { percentChange } from '../lib/finance.js';
import { formatNumber } from '../lib/format.js';
import { copyField, field, numberInput, stack } from '../ui.js';

const number = (value, digits = 4) => (Number.isFinite(value) ? formatNumber(value, digits) : '');

export default {
  mount(root) {
    const oldInput = numberInput(80, { step: 'any', onInput: render });
    const newInput = numberInput(100, { step: 'any', onInput: render });
    const change = copyField('Change');
    const difference = copyField('Difference');
    const factor = copyField('Factor');
    const message = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function render() {
      const before = Number(oldInput.value);
      const after = Number(newInput.value);
      if (oldInput.value === '' || newInput.value === '' || !Number.isFinite(before) || !Number.isFinite(after)) {
        change.set('');
        difference.set('');
        factor.set('');
        message.textContent = 'Enter two numbers to compare.';
        message.className = 'tool-status';
        return;
      }
      if (before === 0) {
        change.set('');
        difference.set(number(after - before));
        factor.set('');
        message.textContent = 'A change from zero has no percentage, because the old value is the divisor. The difference is shown instead.';
        message.className = 'tool-status is-warn';
        return;
      }
      const delta = percentChange(before, after);
      change.set(`${delta > 0 ? '+' : ''}${number(delta)}%`);
      difference.set(`${after - before > 0 ? '+' : ''}${number(after - before)}`);
      factor.set(`${number(after / before)}x`);
      message.textContent = delta === 0
        ? 'The two values are the same, so the change is 0%.'
        : `${Math.abs(number(delta))}% ${delta > 0 ? 'increase' : 'decrease'} from ${number(before)} to ${number(after)}.`;
      message.className = delta === 0 ? 'tool-status is-ok' : 'tool-status';
    }

    root.append(stack(
      el('div', { class: 'grid-2' }, field('Old value', oldInput), field('New value', newInput)),
      el('div', { class: 'grid-3' }, change.el, difference.el, factor.el),
      message,
    ));
    render();
  },
};
