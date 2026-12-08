import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { field, numberInput, select, stack, stats, table } from '../ui.js';

const PRESETS = [
  ['LED Bulb', 10, 8],
  ['Laptop / Monitor', 85, 8],
  ['Refrigerator (avg draw)', 150, 24],
  ['Split AC (1 HP)', 900, 8],
  ['Water Heater', 2000, 1.5],
];

export default {
  mount(root) {
    const wattIn = numberInput(900, { min: 1, step: 10, onInput: calc });
    const hoursIn = numberInput(8, { min: 0, max: 24, step: 0.5, onInput: calc });
    const daysIn = numberInput(30, { min: 1, max: 366, step: 1, onInput: calc });
    const rateIn = numberInput(0.16, { min: 0, step: 0.01, onInput: calc });
    const presetSel = select([
      ['custom', 'Custom wattage'],
      ...PRESETS.map(([name, w, h], i) => [String(i), `${name} (${w}W, ${h}h/day)`]),
    ], 'custom', (v) => {
      if (v !== 'custom') {
        const [, w, h] = PRESETS[Number(v)];
        wattIn.value = w;
        hoursIn.value = h;
      }
      calc();
    });

    const statSlot = el('div');
    const tableSlot = el('div');

    function calc() {
      const watts = Math.max(0, Number(wattIn.value) || 0);
      const hrs = Math.max(0, Math.min(24, Number(hoursIn.value) || 0));
      const days = Math.max(1, Number(daysIn.value) || 30);
      const rate = Math.max(0, Number(rateIn.value) || 0);

      const kwhDay = (watts / 1000) * hrs;
      const kwhPeriod = kwhDay * days;
      const kwhYear = kwhDay * 365;

      statSlot.replaceChildren(stats([
        ['Daily energy', `${formatNumber(kwhDay, 2)} kWh`],
        [`${days}-day energy / cost`, `${formatNumber(kwhPeriod, 2)} kWh / ${formatNumber(kwhPeriod * rate, 2)}`],
        ['Annual energy', `${formatNumber(kwhYear, 1)} kWh`],
        ['Annual cost', formatNumber(kwhYear * rate, 2)],
      ]));

      tableSlot.replaceChildren(table(['Appliance benchmark', 'Power', 'Hrs/day', 'Annual cost @ rate'], PRESETS.map(([n, w, h]) => {
        const yCost = ((w / 1000) * h * 365) * rate;
        return [n, `${w} W`, String(h), formatNumber(yCost, 2)];
      })));
    }

    root.append(stack(
      el('div', { class: 'options' },
        field('Quick preset', presetSel),
        el('div', { class: 'grid-2' }, field('Power draw (Watts)', wattIn), field('Usage hours per day', hoursIn)),
        el('div', { class: 'grid-2' }, field('Billing period (days)', daysIn), field('Electricity tariff per kWh', rateIn))),
      statSlot,
      tableSlot,
    ));

    calc();
  },
};
