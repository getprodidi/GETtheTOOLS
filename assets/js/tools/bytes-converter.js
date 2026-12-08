import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { convert, groupById } from '../lib/units.js';
import { button, field, notice, numberInput, stack, table } from '../ui.js';

const GROUP = groupById('data');

function show(value, digits = 6) {
  if (!Number.isFinite(value)) return '–';
  if (value === 0) return '0';
  const size = Math.abs(value);
  if (size >= 1e15 || size < 1e-9) return value.toExponential(4).replace('e', ' × 10^');
  return formatNumber(Number(value.toPrecision(12)), size < 1 ? 9 : digits);
}

export default {
  mount(root) {
    const valueInput = numberInput(1, { min: 0, step: 'any', onInput: paint });
    const fromSelect = el('select', { class: 'select', 'aria-label': 'From unit', onChange: paint },
      GROUP.units.map((unit) => el('option', { value: unit.id }, unit.name)));
    const toSelect = el('select', { class: 'select', 'aria-label': 'To unit', onChange: paint },
      GROUP.units.map((unit) => el('option', { value: unit.id }, unit.name)));
    fromSelect.value = 'mb';
    toSelect.value = 'mib';

    const result = el('p', { class: 'unit-result', 'aria-live': 'polite' });
    const byteLine = el('p', { class: 'muted' });
    const details = el('div');
    const noteSlot = el('div');

    function paint() {
      const from = GROUP.units.find((unit) => unit.id === fromSelect.value);
      const to = GROUP.units.find((unit) => unit.id === toSelect.value);
      const value = Number(valueInput.value);

      if (!valueInput.value.trim() || !Number.isFinite(value) || value < 0 || !from || !to) {
        result.textContent = 'Enter a size of zero or more.';
        byteLine.textContent = '';
        details.replaceChildren();
        noteSlot.replaceChildren();
        return;
      }

      result.replaceChildren(
        el('strong', null, show(convert(value, GROUP.id, from.id, to.id))),
        ` ${to.name.toLowerCase()}`,
        el('span', { class: 'unit-result__from' }, `${formatNumber(Number(value.toPrecision(12)), 10)} ${from.name.toLowerCase()} equals`),
      );

      const bytes = convert(value, GROUP.id, from.id, 'b');
      byteLine.textContent = `That is ${formatNumber(Number(bytes.toPrecision(12)), 6)} bytes.`;

      details.replaceChildren(table(['Unit', 'Same size'], GROUP.units
        .filter((unit) => unit.id !== from.id)
        .map((unit) => [unit.name, show(convert(value, GROUP.id, from.id, unit.id))])));

      noteSlot.replaceChildren(notice(
        'KB, MB, GB and TB step by 1000. KiB, MiB, GiB and TiB step by 1024. A drive sold as 1 TB holds about 931 GiB, which is the same amount shown in different units.',
        'info',
      ));
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Size', valueInput),
        el('div', { class: 'row', style: { alignItems: 'end' } },
          field('From', fromSelect),
          button('', () => {
            [fromSelect.value, toSelect.value] = [toSelect.value, fromSelect.value];
            paint();
          }, { icon: 'swap', 'aria-label': 'Swap units', title: 'Swap units' }),
          field('To', toSelect))),
      result,
      byteLine,
      details,
      noteSlot,
    ));
    paint();
  },
};
