import { el } from '../lib/dom.js';
import { copyField, field, numberInput, stack, stats } from '../ui.js';

const fmtMoney = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default {
  mount(root) {
    const subIn = numberInput(128.5, { min: 0, step: 0.5, onInput: render });
    const taxIn = numberInput(10, { min: 0, max: 100, step: 0.5, onInput: render });
    const tipIn = numberInput(15, { min: 0, max: 100, step: 1, onInput: render });
    const feeIn = numberInput(0, { min: 0, step: 0.5, onInput: render });
    const peopleIn = numberInput(4, { min: 1, max: 100, step: 1, onInput: render });

    const outField = copyField('Share per person');
    const statSlot = el('div');

    function render() {
      const sub = Math.max(0, Number(subIn.value) || 0);
      const taxPct = Math.max(0, Number(taxIn.value) || 0);
      const tipPct = Math.max(0, Number(tipIn.value) || 0);
      const fee = Math.max(0, Number(feeIn.value) || 0);
      const people = Math.max(1, Math.floor(Number(peopleIn.value) || 1));

      const taxAmt = sub * (taxPct / 100);
      const tipAmt = sub * (tipPct / 100);
      const grand = sub + taxAmt + tipAmt + fee;
      const each = grand / people;

      outField.set(`${fmtMoney(each)} per person (${people} ways)`);
      statSlot.replaceChildren(stats([
        ['Per person', fmtMoney(each)],
        ['Total bill', fmtMoney(grand)],
        ['Tax amount', fmtMoney(taxAmt)],
        ['Tip amount', fmtMoney(tipAmt)],
      ]));
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Bill & group details'),
        el('div', { class: 'grid-2' }, field('Bill subtotal ($)', subIn), field('Number of people', peopleIn)),
        el('div', { class: 'grid-3' }, field('Tax (%)', taxIn), field('Tip (%)', tipIn), field('Extra delivery / service fee ($)', feeIn))),
      outField.el,
      statSlot,
    ));
    render();
  },
};
