import { el } from '../lib/dom.js';
import { field, numberInput, segmented, select, stack, stats } from '../ui.js';

export default {
  mount(root) {
    let tab = 'fuel';
    const tabSel = segmented('ec-tab', [
      ['fuel', 'Trip fuel cost'],
      ['electric', 'Electricity cost'],
      ['pace', 'Running pace'],
    ], tab, (v) => {
      tab = v;
      fuelPane.hidden = v !== 'fuel';
      elecPane.hidden = v !== 'electric';
      pacePane.hidden = v !== 'pace';
    }, { label: 'Calculator' });

    // 1. Fuel cost
    const distIn = numberInput(320, { min: 0, step: 5, onInput: calcFuel });
    const effIn = numberInput(7.5, { min: 0.5, step: 0.1, onInput: calcFuel });
    const priceIn = numberInput(1.65, { min: 0, step: 0.05, onInput: calcFuel });
    const passIn = numberInput(2, { min: 1, step: 1, onInput: calcFuel });
    const fuelStat = el('div');

    function calcFuel() {
      const dist = Math.max(0, Number(distIn.value) || 0);
      const lPer100 = Math.max(0.1, Number(effIn.value) || 7.5);
      const price = Math.max(0, Number(priceIn.value) || 0);
      const pax = Math.max(1, Number(passIn.value) || 1);
      const liters = (dist * lPer100) / 100;
      const cost = liters * price;
      fuelStat.replaceChildren(stats([
        ['Fuel needed', `${liters.toFixed(2)} L`],
        ['Total fuel cost', `$${cost.toFixed(2)}`],
        ['Cost per passenger', `$${(cost / pax).toFixed(2)}`],
        ['Cost per 100 km', `$${(lPer100 * price).toFixed(2)}`],
      ]));
    }
    const fuelPane = el('div', { class: 'stack' },
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Trip metrics'),
        el('div', { class: 'grid-2' }, field('Distance (km)', distIn), field('Consumption (L / 100 km)', effIn), field('Fuel price per liter', priceIn), field('Passengers splitting', passIn))),
      fuelStat);

    // 2. Electricity cost
    const wattsIn = numberInput(450, { min: 1, step: 10, onInput: calcElec });
    const hoursIn = numberInput(8, { min: 0, max: 24, step: 0.5, onInput: calcElec });
    const rateIn = numberInput(0.16, { min: 0, step: 0.01, onInput: calcElec });
    const elecStat = el('div');

    function calcElec() {
      const w = Math.max(0, Number(wattsIn.value) || 0);
      const h = Math.max(0, Math.min(24, Number(hoursIn.value) || 0));
      const rate = Math.max(0, Number(rateIn.value) || 0);
      const kwhDay = (w * h) / 1000;
      elecStat.replaceChildren(stats([
        ['Energy per day', `${kwhDay.toFixed(2)} kWh`],
        ['Monthly cost (30d)', `$${(kwhDay * 30 * rate).toFixed(2)}`],
        ['Yearly cost (365d)', `$${(kwhDay * 365 * rate).toFixed(2)}`],
      ]));
    }
    const elecPane = el('div', { class: 'stack' },
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Device wattage & tariff'),
        el('div', { class: 'grid-3' }, field('Power draw (Watts)', wattsIn), field('Hours used per day', hoursIn), field('Rate ($ / kWh)', rateIn))),
      elecStat);
    elecPane.hidden = true;

    // 3. Running pace
    const runDistIn = numberInput(10, { min: 0.1, step: 0.1, onInput: calcPace });
    const unitSel = select([['km', 'Kilometers'], ['mi', 'Miles']], 'km', calcPace);
    const minIn = numberInput(50, { min: 0, step: 1, onInput: calcPace });
    const secIn = numberInput(0, { min: 0, max: 59, step: 1, onInput: calcPace });
    const paceStat = el('div');

    const fmtPace = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
    const fmtClock = (sec) => {
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = Math.round(sec % 60);
      return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
    };

    function calcPace() {
      const dist = Math.max(0.1, Number(runDistIn.value) || 1);
      const totalSec = Math.max(1, (Number(minIn.value) || 0) * 60 + (Number(secIn.value) || 0));
      const km = unitSel.value === 'mi' ? dist * 1.60934 : dist;
      const mi = unitSel.value === 'km' ? dist / 1.60934 : dist;
      const secPerKm = totalSec / km;
      const speedKmh = km / (totalSec / 3600);
      paceStat.replaceChildren(stats([
        ['Pace / km', `${fmtPace(secPerKm)} /km`],
        ['Pace / mile', `${fmtPace(totalSec / mi)} /mi`],
        ['Average speed', `${speedKmh.toFixed(2)} km/h`],
        ['Est. 5K / 10K / Half', `${fmtClock(secPerKm * 5)} / ${fmtClock(secPerKm * 10)} / ${fmtClock(secPerKm * 21.0975)}`],
      ]));
    }

    const pacePane = el('div', { class: 'stack' },
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Distance & target finish time'),
        el('div', { class: 'grid-2' }, field('Distance', runDistIn), field('Unit', unitSel)),
        el('div', { class: 'grid-2' }, field('Minutes', minIn), field('Seconds', secIn))),
      paceStat);
    pacePane.hidden = true;

    root.append(stack(tabSel, fuelPane, elecPane, pacePane));
    calcFuel();
    calcElec();
    calcPace();
  },
};
