import { el } from '../lib/dom.js';
import { UNIT_GROUPS, convert } from '../lib/units.js';
import { formatNumber } from '../lib/format.js';
import { button, field, stack, table, textInput } from '../ui.js';

function show(value) {
  if (!Number.isFinite(value)) return '–';
  if (value === 0) return '0';
  const size = Math.abs(value);
  if (size >= 1e15 || size < 1e-9) return value.toExponential(4).replace('e', ' × 10^');
  return formatNumber(Number(value.toPrecision(12)), size < 1 ? 8 : 6);
}

export default {
  mount(root) {
    let group = UNIT_GROUPS[0];
    const fromSelect = el('select', { class: 'select', 'aria-label': 'From unit', onChange: paint });
    const toSelect = el('select', { class: 'select', 'aria-label': 'To unit', onChange: paint });
    const valueInput = textInput('1', { placeholder: 'Enter a number', inputMode: 'decimal' });
    valueInput.addEventListener('input', paint);
    const result = el('p', { class: 'unit-result', 'aria-live': 'polite' });
    const details = el('div');

    const chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Measurement' },
      UNIT_GROUPS.map((entry) => el('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(entry === group), onClick: () => switchGroup(entry),
      }, entry.name)));

    function fill(select, selected) {
      select.replaceChildren(...group.units.map((unit) => el('option', { value: unit.id }, unit.name)));
      select.value = selected;
    }

    function switchGroup(next) {
      group = next;
      fill(fromSelect, group.defaults[0]);
      fill(toSelect, group.defaults[1]);
      [...chips.children].forEach((chip) => chip.setAttribute('aria-pressed', String(chip.textContent === group.name)));
      paint();
    }

    function paint() {
      const from = group.units.find((unit) => unit.id === fromSelect.value);
      const to = group.units.find((unit) => unit.id === toSelect.value);
      const value = Number(valueInput.value);
      if (!valueInput.value.trim() || !Number.isFinite(value) || !from || !to) {
        result.textContent = 'Enter a number to convert.';
        details.replaceChildren();
        return;
      }
      const converted = convert(value, group.id, from.id, to.id);
      result.replaceChildren(
        el('strong', null, show(converted)),
        ` ${to.name.toLowerCase()}`,
        el('span', { class: 'unit-result__from' }, `${formatNumber(Number(value.toPrecision(12)), 10)} ${from.name.toLowerCase()} equals`),
      );
      details.replaceChildren(table(['Unit', 'Equivalent'], group.units
        .filter((unit) => unit.id !== from.id)
        .map((unit) => [unit.name, `${show(convert(value, group.id, from.id, unit.id))} ${unit.name.toLowerCase()}`])));
    }

    root.append(stack(
      chips,
      el('div', { class: 'unit-form' },
        field('Value', valueInput),
        field('From', fromSelect),
        el('span', { class: 'unit-swap' }, button('', () => {
          [fromSelect.value, toSelect.value] = [toSelect.value, fromSelect.value];
          paint();
        }, { icon: 'swap', 'aria-label': 'Swap units', title: 'Swap units' })),
        field('To', toSelect)),
      result,
      details,
    ));
    switchGroup(group);
  },
};
