import { el } from '../lib/dom.js';
import { splitEvenly, tip } from '../lib/finance.js';
import { button, checkbox, field, notice, numberInput, stack, stats } from '../ui.js';

const money = (value) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default {
  mount(root) {
    let roundUp = false;
    const billInput = numberInput(85.4, { min: 0, step: 'any', onInput: render });
    const tipInput = numberInput(18, { min: 0, max: 200, step: 'any', onInput: render });
    const peopleInput = numberInput(3, { min: 1, max: 100, step: 1, onInput: render });
    const roundBox = checkbox('Round total up to the next whole number', false, (on) => {
      roundUp = on;
      render();
    });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const noteSlot = el('div');

    function render() {
      noteSlot.replaceChildren();
      const bill = Number(billInput.value);
      const pct = Number(tipInput.value);
      const people = Math.round(Number(peopleInput.value));

      if (!Number.isFinite(bill) || bill < 0 || !Number.isFinite(pct) || pct < 0 || !Number.isInteger(people) || people < 1 || people > 100) {
        status.textContent = 'Enter a non-negative bill and tip percentage, and 1 to 100 people.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';
      const result = tip({ bill, tip: pct, people, roundUp });
      const entries = [
        ['Total per person', money(result.perPerson)],
        ['Tip per person', money(result.tipPerPerson)],
        ['Total bill', money(result.total)],
        ['Total tip', money(result.tipAmount)],
      ];
      cards.replaceChildren(stats(entries));

      if (people > 1) {
        const shares = splitEvenly(result.total, people);
        const unique = [...new Set(shares)];
        if (unique.length > 1) {
          const high = Math.max(...unique);
          const low = Math.min(...unique);
          const highCount = shares.filter((s) => s === high).length;
          const lowCount = people - highCount;
          noteSlot.append(notice(
            `${money(result.total)} does not divide evenly into ${people} shares: ${highCount} ${highCount === 1 ? 'person pays' : 'people pay'} ${money(high)} and ${lowCount} pay ${money(low)} so the shares add up exactly.`,
            'info',
          ));
        }
      }
    }

    const presets = el('div', { class: 'toolbar' },
      el('span', { class: 'field__label' }, 'Quick tip:'),
      ...[10, 15, 18, 20, 25].map((pct) => button(`${pct}%`, () => {
        tipInput.value = String(pct);
        render();
      }, { size: 'sm' })));

    root.append(stack(
      el('div', { class: 'grid-3' },
        field('Bill amount', billInput),
        field('Tip (%)', tipInput),
        field('Split between (people)', peopleInput)),
      presets,
      roundBox,
      status,
      cards,
      noteSlot,
    ));
    render();
  },
};
