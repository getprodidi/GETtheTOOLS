import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { checkbox, field, numberInput, select, stack, stats } from '../ui.js';

export default {
  mount(root) {
    let unit = 'metric';
    let roundTrip = false;
    const distIn = numberInput(180, { min: 0, step: 5, onInput: calc });
    const effIn = numberInput(7.2, { min: 0.1, step: 0.1, onInput: calc });
    const priceIn = numberInput(1.65, { min: 0, step: 0.05, onInput: calc });
    const passIn = numberInput(2, { min: 1, max: 50, step: 1, onInput: calc });
    const effModeSel = select([
      ['l100km', 'L / 100 km (Metric)'],
      ['kml', 'km / L (Metric)'],
      ['mpg_us', 'MPG (US)'],
    ], 'l100km', (v) => { unit = v; calc(); });
    const tripCheck = checkbox('Round trip (x2 distance)', false, (v) => { roundTrip = v; calc(); });
    const statSlot = el('div');

    function calc() {
      const dist = Math.max(0, Number(distIn.value) || 0) * (roundTrip ? 2 : 1);
      const eff = Math.max(0.01, Number(effIn.value) || 1);
      const price = Math.max(0, Number(priceIn.value) || 0);
      const pax = Math.max(1, Math.round(Number(passIn.value) || 1));

      let liters = 0;
      if (unit === 'l100km') liters = (dist * eff) / 100;
      else if (unit === 'kml') liters = dist / eff;
      else liters = (dist / eff) * 3.785411784; // dist treated as miles when MPG chosen

      const volDisplay = unit === 'mpg_us' ? `${formatNumber(dist / eff, 2)} gal` : `${formatNumber(liters, 2)} L`;
      const cost = (unit === 'mpg_us' ? dist / eff : liters) * price;
      const co2Kg = liters * 2.31;

      statSlot.replaceChildren(stats([
        ['Total distance', `${formatNumber(dist, 1)} ${unit === 'mpg_us' ? 'mi' : 'km'}`],
        ['Fuel required', volDisplay],
        ['Total trip cost', `${formatNumber(cost, 2)} (${formatNumber(cost / pax, 2)} / person)`],
        ['Est. CO2 footprint', `${formatNumber(co2Kg, 1)} kg`],
      ]));
    }

    root.append(stack(
      el('div', { class: 'options' },
        field('Efficiency unit', effModeSel),
        el('div', { class: 'grid-2' }, field('Distance (one way)', distIn), field('Fuel consumption / economy', effIn)),
        el('div', { class: 'grid-2' }, field('Fuel price per L (or gal)', priceIn), field('Passengers splitting cost', passIn)),
        tripCheck),
      statSlot,
    ));

    calc();
  },
};
