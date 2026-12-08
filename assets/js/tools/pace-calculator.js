import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { field, numberInput, select, stack, stats, table } from '../ui.js';

const RACES = [
  ['1 km', 1],
  ['5 km', 5],
  ['10 km', 10],
  ['Half Marathon (21.0975 km)', 21.0975],
  ['Marathon (42.195 km)', 42.195],
];

const fmtClock = (totalSec) => {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
    : `${m}:${String(rem).padStart(2, '0')}`;
};

export default {
  mount(root) {
    let unit = 'km';
    const distIn = numberInput(10, { min: 0.1, step: 0.5, onInput: calc });
    const unitSel = select([['km', 'Kilometers (km)'], ['mi', 'Miles (mi)']], unit, (v) => { unit = v; calc(); });
    const hrsIn = numberInput(0, { min: 0, max: 99, step: 1, onInput: calc });
    const minsIn = numberInput(50, { min: 0, max: 59, step: 1, onInput: calc });
    const secsIn = numberInput(0, { min: 0, max: 59, step: 1, onInput: calc });

    const statSlot = el('div');
    const splitSlot = el('div');

    function calc() {
      const distRaw = Math.max(0.01, Number(distIn.value) || 1);
      const km = unit === 'mi' ? distRaw * 1.609344 : distRaw;
      const mi = km / 1.609344;
      const totalSec = Math.max(1, (Number(hrsIn.value) || 0) * 3600 + (Number(minsIn.value) || 0) * 60 + (Number(secsIn.value) || 0));

      const secPerKm = totalSec / km;
      const secPerMi = totalSec / mi;
      const kmh = (km / totalSec) * 3600;
      const mph = (mi / totalSec) * 3600;

      statSlot.replaceChildren(stats([
        ['Pace (/km)', `${fmtClock(secPerKm)} /km`],
        ['Pace (/mi)', `${fmtClock(secPerMi)} /mi`],
        ['Speed (km/h)', `${formatNumber(kmh, 2)} km/h`],
        ['Speed (mph)', `${formatNumber(mph, 2)} mph`],
      ]));

      splitSlot.replaceChildren(table(['Race distance', 'Predicted finish @ pace'], RACES.map(([label, dKm]) => [
        label,
        fmtClock(secPerKm * dKm),
      ])));
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Distance', distIn), field('Unit', unitSel)),
        el('div', { class: 'grid-3' }, field('Hours', hrsIn), field('Minutes', minsIn), field('Seconds', secsIn))),
      statSlot,
      splitSlot,
    ));

    calc();
  },
};
