import { el } from '../lib/dom.js';
import { convert, groupById } from '../lib/units.js';
import { formatNumber } from '../lib/format.js';
import { button, field, notice, numberInput, stack, table } from '../ui.js';

const GROUP = groupById('area');

function show(value) {
  if (!Number.isFinite(value)) return '–';
  if (value === 0) return '0';
  const size = Math.abs(value);
  if (size >= 1e12 || size < 1e-6) return value.toExponential(4).replace('e', ' × 10^');
  return formatNumber(Number(value.toPrecision(12)), size < 1 ? 8 : 6);
}

export default {
  mount(root) {
    const valueInput = numberInput(1, { min: 0, step: 'any', onInput: paint });
    const fromSelect = el('select', { class: 'select', 'aria-label': 'From unit', onChange: paint },
      GROUP.units.map((unit) => el('option', { value: unit.id }, unit.name)));
    const toSelect = el('select', { class: 'select', 'aria-label': 'To unit', onChange: paint },
      GROUP.units.map((unit) => el('option', { value: unit.id }, unit.name)));
    fromSelect.value = GROUP.defaults[0];
    toSelect.value = GROUP.defaults[1];

    const result = el('p', { class: 'unit-result', 'aria-live': 'polite' });
    const details = el('div');
    const noteSlot = el('div');

    function paint() {
      const from = GROUP.units.find((unit) => unit.id === fromSelect.value);
      const to = GROUP.units.find((unit) => unit.id === toSelect.value);
      const value = Number(valueInput.value);

      if (!valueInput.value.trim() || !Number.isFinite(value) || value < 0 || !from || !to) {
        result.textContent = 'Enter an area of zero or more.';
        details.replaceChildren();
        noteSlot.replaceChildren();
        return;
      }

      result.replaceChildren(
        el('strong', null, show(convert(value, GROUP.id, from.id, to.id))),
        ` ${to.name.toLowerCase()}`,
        el('span', { class: 'unit-result__from' }, `${formatNumber(Number(value.toPrecision(12)), 10)} ${from.name.toLowerCase()} equals`),
      );

      details.replaceChildren(table(['Unit', 'Same area'], GROUP.units
        .filter((unit) => unit.id !== from.id)
        .map((unit) => [unit.name, show(convert(value, GROUP.id, from.id, unit.id))])));

      noteSlot.replaceChildren(notice(
        'Acres, hectares and square feet follow their legal definitions exactly. A floor area measured on site is usually smaller than the rectangle around it, so treat the result as a conversion and not as a survey.',
        'info',
      ));
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Area', valueInput),
        el('div', { class: 'row', style: { alignItems: 'end' } },
          field('From', fromSelect),
          button('', () => {
            [fromSelect.value, toSelect.value] = [toSelect.value, fromSelect.value];
            paint();
          }, { icon: 'swap', 'aria-label': 'Swap units', title: 'Swap units' }),
          field('To', toSelect))),
      result,
      details,
      noteSlot,
    ));
    paint();
  },
};
