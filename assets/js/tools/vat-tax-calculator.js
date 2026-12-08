import { el } from '../lib/dom.js';
import { tax } from '../lib/finance.js';
import { button, copyField, field, numberInput, segmented, stack, stats } from '../ui.js';

const money = (value) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default {
  mount(root) {
    let mode = 'add';
    const amountInput = numberInput(100, { min: 0, step: 'any', onInput: render });
    const rateInput = numberInput(20, { min: 0, max: 200, step: 'any', onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const netField = copyField('Net price (before tax)');
    const taxField = copyField('Tax amount');
    const grossField = copyField('Gross price (with tax)');

    function render() {
      const amount = Number(amountInput.value);
      const rate = Number(rateInput.value);
      if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(rate) || rate < 0) {
        status.textContent = 'Enter non-negative values for amount and tax rate.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        netField.set('');
        taxField.set('');
        grossField.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';
      const result = tax({ amount, rate, mode });
      cards.replaceChildren(stats([
        ['Net price', money(result.net)],
        [`Tax (${rate}%)`, money(result.tax)],
        ['Gross total', money(result.gross)],
      ]));
      netField.set(result.net.toFixed(2));
      taxField.set(result.tax.toFixed(2));
      grossField.set(result.gross.toFixed(2));
    }

    const presets = el('div', { class: 'toolbar' },
      el('span', { class: 'field__label' }, 'Common rates:'),
      ...[5, 7, 10, 11, 15, 20, 21].map((r) => button(`${r}%`, () => {
        rateInput.value = String(r);
        render();
      }, { size: 'sm' })));

    root.append(stack(
      segmented('vat-mode', [
        ['add', 'Add tax to net price'],
        ['remove', 'Remove tax from gross price'],
      ], mode, (v) => {
        mode = v;
        render();
      }, { label: 'Direction' }),
      el('div', { class: 'grid-2' },
        field('Amount', amountInput),
        field('Tax / VAT rate (%)', rateInput)),
      presets,
      status,
      cards,
      netField.el,
      taxField.el,
      grossField.el,
    ));
    render();
  },
};
