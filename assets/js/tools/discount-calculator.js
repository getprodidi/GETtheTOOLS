import { el } from '../lib/dom.js';
import { discount } from '../lib/finance.js';
import { button, copyField, field, numberInput, stack, stats } from '../ui.js';

const money = (value) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default {
  mount(root) {
    const priceInput = numberInput(80, { min: 0, step: 'any', onInput: render });
    const percentInput = numberInput(25, { min: 0, max: 100, step: 'any', onInput: render });
    const taxInput = numberInput(0, { min: 0, max: 100, step: 'any', onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const finalField = copyField('Final price');
    const savedField = copyField('Amount saved');

    function render() {
      const price = Number(priceInput.value);
      const percent = Number(percentInput.value);
      const tax = Number(taxInput.value) || 0;

      if (!Number.isFinite(price) || !Number.isFinite(percent) || price < 0 || percent < 0 || percent > 100 || tax < 0) {
        status.textContent = 'Enter a non-negative price, a discount between 0% and 100%, and a non-negative tax rate.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        finalField.set('');
        savedField.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';
      const result = discount({ price, percent, tax });
      const entries = [
        [tax > 0 ? 'Final price (with tax)' : 'Final price', money(result.withTax)],
        ['You save', money(result.saved)],
      ];
      if (tax > 0) {
        entries.push(['Price before tax', money(result.finalPrice)], ['Sales tax', money(result.taxAmount)]);
      }
      cards.replaceChildren(stats(entries));
      finalField.set(money(result.withTax));
      savedField.set(money(result.saved));
    }

    const presets = el('div', { class: 'toolbar' },
      el('span', { class: 'field__label' }, 'Quick discount:'),
      ...[10, 15, 20, 25, 30, 50, 70].map((pct) => button(`${pct}%`, () => {
        percentInput.value = String(pct);
        render();
      }, { size: 'sm' })));

    root.append(stack(
      el('div', { class: 'grid-3' },
        field('Original price', priceInput),
        field('Discount (%)', percentInput),
        field('Sales tax (%)', taxInput, 'Optional, applied after the discount.')),
      presets,
      status,
      cards,
      finalField.el,
      savedField.el,
    ));
    render();
  },
};
