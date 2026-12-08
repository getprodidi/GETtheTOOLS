// Wave 4 Utilities: savings goal, weighted average, UPC-A barcode, ISO week, working days, add/subtract days,
// ISO-8601 dates, relative time, EN/ID number-to-words, exact BigInt factorial, exponents, logarithms, modulo,
// proportions, time duration arithmetic, and dedicated unit converters.
import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { canvasToBlob } from '../lib/imaging.js';
import { formatDate, relativeTime } from '../lib/time.js';
import {
  addDaysToIso, encodeUpcA, factorialBigInt, isoWeekInfo, numberToEnglishWords,
  numberToIndonesianWords, savingsGoalMonths, weightedAverageCalc, workingDaysBetween,
} from '../lib/wave4.js';
import { button, checkbox, copyField, copyWithToast, download, downloadText, field, numberInput, select, stack, stats, textarea, textInput } from '../ui.js';

export const savingsGoal = {
  mount(root) {
    const goalIn = numberInput(25000, { min: 1, step: 500, onInput: calc });
    const initIn = numberInput(3000, { min: 0, step: 250, onInput: calc });
    const monIn = numberInput(600, { min: 0, step: 50, onInput: calc });
    const rateIn = numberInput(6.5, { min: 0, max: 50, step: 0.25, onInput: calc });
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function calc() {
      try {
        const res = savingsGoalMonths({ goal: goalIn.value, initial: initIn.value, monthly: monIn.value, annualRatePct: rateIn.value });
        statSlot.replaceChildren(stats([
          ['Months to target', `${res.months} months (${res.years} yrs)`],
          ['Projected balance', `$${formatNumber(res.finalBalance, 2)}`],
          ['Total contributed', `$${formatNumber(res.contributed, 2)}`],
          ['Interest earned', `$${formatNumber(res.interestEarned, 2)}`],
        ]));
        status.textContent = `Goal reached in ${res.months} months.`; status.className = 'tool-status is-ok';
      } catch (err) { statSlot.replaceChildren(); status.textContent = err.message; status.className = 'tool-status is-error'; }
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Savings target ($)', goalIn), field('Initial deposit ($)', initIn)), el('div', { class: 'grid-2' }, field('Monthly deposit ($)', monIn), field('Annual yield (%)', rateIn))), status, statSlot));
    calc();
  },
};

export const weightedAverage = {
  mount(root) {
    const rawIn = textarea({ value: '85, 20\n92, 30\n78, 50', rows: 5, 'aria-label': 'Value, Weight pairs per line', onInput: calc });
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    function calc() {
      try {
        const pairs = rawIn.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
          const [v, w] = l.split(/[\s,;:\t]+/);
          return { value: Number(v), weight: Number(w ?? 1) };
        });
        const r = weightedAverageCalc(pairs);
        statSlot.replaceChildren(stats([
          ['Weighted average', formatNumber(r.weightedAvg, 4)],
          ['Simple average', formatNumber(r.simpleAvg, 4)],
          ['Total weight', formatNumber(r.totalWeight, 2)],
          ['Items', String(r.count)],
        ]));
        status.textContent = 'Calculated weighted mean.'; status.className = 'tool-status is-ok';
      } catch (err) { statSlot.replaceChildren(); status.textContent = err.message; status.className = 'tool-status is-error'; }
    }
    root.append(stack(field('Enter value, weight pairs (one per line)', rawIn), status, statSlot));
    calc();
  },
};

export const upcBarcode = {
  mount(root, ctx) {
    const valIn = textInput(ctx.text?.trim() || '03600029145', { class: 'input input--mono', 'aria-label': '11 or 12 UPC digits', onInput: render });
    const canvas = el('canvas', { class: 'preview-canvas', width: 320, height: 140 });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    const outField = copyField('Full 12-digit UPC-A');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    let lastSvg = '';

    function render() {
      try {
        const upc = encodeUpcA(valIn.value);
        outField.set(upc.digits);
        const bw = 2; const bh = 100; const q = 14;
        const totalW = q * 2 + upc.bits.length * bw;
        canvas.width = totalW; canvas.height = bh + 32;
        const c = canvas.getContext('2d');
        c.fillStyle = '#ffffff'; c.fillRect(0, 0, canvas.width, canvas.height);
        c.fillStyle = '#000000';
        const rects = [];
        for (let i = 0; i < upc.bits.length; i += 1) {
          if (upc.bits[i] === '1') {
            c.fillRect(q + i * bw, 10, bw, bh);
            rects.push(`<rect x="${q + i * bw}" y="10" width="${bw}" height="${bh}"/>`);
          }
        }
        c.font = '14px monospace'; c.textAlign = 'center'; c.fillText(upc.digits, totalW / 2, bh + 26);
        lastSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${bh + 32}" viewBox="0 0 ${totalW} ${bh + 32}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects.join('')}</g><text x="50%" y="${bh + 26}" font-family="monospace" font-size="14" text-anchor="middle">${upc.digits}</text></svg>`;
        status.textContent = `Valid UPC-A generated (check digit: ${upc.checkDigit}).`; status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message; status.className = 'tool-status is-error';
      }
    }
    root.append(stack(field('11 digits (or 12 with check digit)', valIn), el('div', { class: 'toolbar' }, button('Download PNG', async () => download(await canvasToBlob(canvas, 'image/png', 1), 'upc-a.png'), { variant: 'primary', size: 'sm', icon: 'download' }), button('Download SVG', () => lastSvg && downloadText(lastSvg, 'upc-a.svg', 'image/svg+xml;charset=utf-8'), { size: 'sm', icon: 'download' })), status, outField.el, stage));
    render();
  },
};

export const weekNumber = {
  mount(root) {
    const dateIn = el('input', { class: 'input', type: 'date', value: formatDate(new Date()), onInput: calc });
    const statSlot = el('div');
    function calc() {
      try {
        const w = isoWeekInfo(dateIn.value);
        statSlot.replaceChildren(stats([
          ['ISO Week', `Week ${w.isoWeek} (${w.isoYear})`],
          ['ISO Week Date', w.weekString],
          ['Day of year', `${w.dayOfYear}`],
          ['Mon - Sun range', `${w.weekStart} to ${w.weekEnd}`],
        ]));
      } catch { /* ignore incomplete input */ }
    }
    root.append(stack(field('Pick a date', dateIn), statSlot));
    calc();
  },
};

export const workingDays = {
  mount(root) {
    const sIn = el('input', { class: 'input', type: 'date', value: '2026-12-01', onInput: calc });
    const eIn = el('input', { class: 'input', type: 'date', value: '2026-12-31', onInput: calc });
    const holIn = textInput('2026-12-25', { placeholder: 'Optional YYYY-MM-DD holidays, comma separated', onInput: calc });
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    function calc() {
      try {
        const r = workingDaysBetween(sIn.value, eIn.value, holIn.value);
        statSlot.replaceChildren(stats([
          ['Business days', String(r.workingDays)],
          ['Calendar days', String(r.calendarDays)],
          ['Weekends skipped', String(r.weekendDays)],
          ['Holidays skipped', String(r.skippedHolidays)],
        ]));
        status.textContent = 'Calculated Mon-Fri business days.'; status.className = 'tool-status is-ok';
      } catch (err) { status.textContent = err.message; status.className = 'tool-status is-error'; }
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Start date', sIn), field('End date', eIn)), field('Holidays to exclude (YYYY-MM-DD, comma-separated)', holIn)), status, statSlot));
    calc();
  },
};

export const addDays = {
  mount(root) {
    const dIn = el('input', { class: 'input', type: 'date', value: formatDate(new Date()), onInput: calc });
    const deltaIn = numberInput(30, { step: 1, onInput: calc });
    let bizOnly = false;
    const bizCheck = checkbox('Count business days only (Mon-Fri)', false, (v) => { bizOnly = v; calc(); });
    const statSlot = el('div');
    function calc() {
      try {
        const r = addDaysToIso(dIn.value, Number(deltaIn.value) || 0, bizOnly);
        statSlot.replaceChildren(stats([['Result date', r.iso], ['Day of week', r.weekday]]));
      } catch { /* wait for complete date */ }
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Start date', dIn), field('Days to add (negative to subtract)', deltaIn)), bizCheck), statSlot));
    calc();
  },
};

export const iso8601Formatter = {
  mount(root) {
    const dtIn = el('input', { class: 'input', type: 'datetime-local', value: new Date().toISOString().slice(0, 16), onInput: calc });
    const fIso = copyField('ISO 8601 (UTC)');
    const fRfc = copyField('RFC 2822 / HTTP');
    const fUnix = copyField('Unix timestamp (seconds)');
    const fMs = copyField('Unix timestamp (ms)');
    function calc() {
      const d = new Date(dtIn.value);
      if (Number.isNaN(d.getTime())) return;
      fIso.set(d.toISOString()); fRfc.set(d.toUTCString());
      fUnix.set(String(Math.floor(d.getTime() / 1000))); fMs.set(String(d.getTime()));
    }
    root.append(stack(field('Local date & time', dtIn), fIso.el, fRfc.el, fUnix.el, fMs.el));
    calc();
  },
};

export const relativeTimeTool = {
  mount(root) {
    const dtIn = el('input', { class: 'input', type: 'datetime-local', value: new Date(Date.now() - 86400000 * 3).toISOString().slice(0, 16), onInput: calc });
    const outField = copyField('Relative description');
    function calc() {
      const d = new Date(dtIn.value);
      if (!Number.isNaN(d.getTime())) outField.set(relativeTime(d, new Date()));
    }
    root.append(stack(field('Target date & time', dtIn), outField.el));
    calc();
  },
};

export const numberToWords = {
  mount(root, ctx) {
    const nIn = textInput(ctx.text?.trim() || '202645', { 'aria-label': 'Number input', onInput: calc });
    const enF = copyField('English words');
    const idF = copyField('Indonesian (Terbilang)');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    function calc() {
      try {
        enF.set(numberToEnglishWords(nIn.value));
        idF.set(numberToIndonesianWords(nIn.value));
        status.textContent = 'Converted number to words.'; status.className = 'tool-status is-ok';
      } catch (err) { status.textContent = err.message; status.className = 'tool-status is-error'; }
    }
    root.append(stack(field('Enter any number (integer or decimal)', nIn), status, enF.el, idF.el));
    calc();
  },
};

export const factorialCalculator = {
  mount(root) {
    const nIn = numberInput(25, { min: 0, max: 500, step: 1, onInput: calc });
    const outField = copyField('Exact n!');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    function calc() {
      try {
        const res = factorialBigInt(Number(nIn.value));
        outField.set(res.exact);
        status.textContent = `${res.n}! has ${res.digits} digits.`; status.className = 'tool-status is-ok';
      } catch (err) { outField.set(''); status.textContent = err.message; status.className = 'tool-status is-error'; }
    }
    root.append(stack(field('Integer n (0 to 500)', nIn), status, outField.el));
    calc();
  },
};

export const exponentCalculator = {
  mount(root) {
    const bIn = numberInput(2, { step: 'any', onInput: calc });
    const eIn = numberInput(16, { step: 'any', onInput: calc });
    const statSlot = el('div');
    function calc() {
      const b = Number(bIn.value) || 0; const e = Number(eIn.value) || 0;
      const pow = b ** e;
      const rootVal = e !== 0 ? (b < 0 && e % 2 === 1 ? -((-b) ** (1 / e)) : b ** (1 / e)) : NaN;
      statSlot.replaceChildren(stats([
        [`${b} ^ ${e}`, Number.isFinite(pow) ? formatNumber(pow, 6) : 'Overflow'],
        [`${e}-th root of ${b}`, Number.isFinite(rootVal) ? formatNumber(rootVal, 6) : 'Undefined'],
      ]));
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Base (x)', bIn), field('Exponent / Root index (n)', eIn))), statSlot));
    calc();
  },
};

export const logarithmCalculator = {
  mount(root) {
    const xIn = numberInput(1024, { min: 0.000001, step: 'any', onInput: calc });
    const bIn = numberInput(2, { min: 0.000001, step: 'any', onInput: calc });
    const statSlot = el('div');
    function calc() {
      const x = Number(xIn.value); const b = Number(bIn.value);
      if (x <= 0 || b <= 0 || b === 1) return;
      statSlot.replaceChildren(stats([
        [`log base ${b}(${x})`, formatNumber(Math.log(x) / Math.log(b), 6)],
        ['log10(x)', formatNumber(Math.log10(x), 6)],
        ['ln(x) natural log', formatNumber(Math.log(x), 6)],
        ['log2(x)', formatNumber(Math.log2(x), 6)],
      ]));
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Value (x > 0)', xIn), field('Custom base (b != 1)', bIn))), statSlot));
    calc();
  },
};

export const moduloCalculator = {
  mount(root) {
    const aIn = numberInput(17, { step: 1, onInput: calc });
    const bIn = numberInput(5, { step: 1, onInput: calc });
    const statSlot = el('div');
    function calc() {
      const a = Number(aIn.value) || 0; const b = Number(bIn.value) || 1;
      if (b === 0) return;
      const rem = a % b;
      const mod = ((a % b) + Math.abs(b)) % Math.abs(b);
      statSlot.replaceChildren(stats([
        ['Euclidean Modulo (0..|b|-1)', String(mod)],
        ['Truncated Remainder (a % b)', String(rem)],
        ['Integer Quotient (floor)', String(Math.floor(a / b))],
      ]));
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Dividend (a)', aIn), field('Divisor (b)', bIn))), statSlot));
    calc();
  },
};

export const proportionCalculator = {
  mount(root) {
    const aIn = numberInput(16, { step: 'any', onInput: calc });
    const bIn = numberInput(9, { step: 'any', onInput: calc });
    const cIn = numberInput(1920, { step: 'any', onInput: calc });
    const outF = copyField('Solved x in a : b = c : x');
    function calc() {
      const a = Number(aIn.value); const b = Number(bIn.value); const c = Number(cIn.value);
      if (a && Number.isFinite(b) && Number.isFinite(c)) outF.set(formatNumber((b * c) / a, 4));
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-3' }, field('a', aIn), field('b', bIn), field('c', cIn))), outF.el));
    calc();
  },
};

export const timeCalculator = {
  mount(root) {
    const aIn = textInput('01:45:30', { 'aria-label': 'Duration A (HH:MM:SS)', onInput: calc });
    const bIn = textInput('00:35:45', { 'aria-label': 'Duration B (HH:MM:SS)', onInput: calc });
    let op = 'add';
    const opSel = select([['add', 'Add (A + B)'], ['sub', 'Subtract (A - B)']], op, (v) => { op = v; calc(); });
    const statSlot = el('div');
    const toSec = (s) => { const p = s.split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0] || 0; };
    const fmt = (sec) => { const neg = sec < 0; const a = Math.abs(Math.round(sec)); return `${neg ? '-' : ''}${String(Math.floor(a / 3600)).padStart(2, '0')}:${String(Math.floor((a % 3600) / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`; };
    function calc() {
      const tot = op === 'add' ? toSec(aIn.value) + toSec(bIn.value) : toSec(aIn.value) - toSec(bIn.value);
      statSlot.replaceChildren(stats([['Result (HH:MM:SS)', fmt(tot)], ['Total minutes', formatNumber(tot / 60, 2)], ['Total seconds', String(tot)]]));
    }
    root.append(stack(el('div', { class: 'options' }, field('Operation', opSel), el('div', { class: 'grid-2' }, field('Time A', aIn), field('Time B', bIn))), statSlot));
    calc();
  },
};

function makeFocusedUnitTool(unitsMap, defaultFrom, defaultTo) {
  return {
    mount(root) {
      const keys = Object.keys(unitsMap);
      let from = defaultFrom; let to = defaultTo;
      const valIn = numberInput(1, { step: 'any', onInput: calc });
      const fromSel = select(keys.map((k) => [k, unitsMap[k].label]), from, (v) => { from = v; calc(); });
      const toSel = select(keys.map((k) => [k, unitsMap[k].label]), to, (v) => { to = v; calc(); });
      const outF = copyField('Converted value');
      function calc() {
        const v = Number(valIn.value) || 0;
        const base = unitsMap[from].toBase(v);
        const res = unitsMap[to].fromBase(base);
        outF.set(`${formatNumber(res, 6)} ${to}`);
      }
      root.append(stack(el('div', { class: 'options' }, field('Input value', valIn), el('div', { class: 'grid-2' }, field('From', fromSel), field('To', toSel))), outF.el));
      calc();
    },
  };
}

export const lengthConverter = makeFocusedUnitTool({
  m: { label: 'Meters (m)', toBase: (v) => v, fromBase: (v) => v },
  km: { label: 'Kilometers (km)', toBase: (v) => v * 1000, fromBase: (v) => v / 1000 },
  cm: { label: 'Centimeters (cm)', toBase: (v) => v / 100, fromBase: (v) => v * 100 },
  mm: { label: 'Millimeters (mm)', toBase: (v) => v / 1000, fromBase: (v) => v * 1000 },
  mi: { label: 'Miles (mi)', toBase: (v) => v * 1609.344, fromBase: (v) => v / 1609.344 },
  ft: { label: 'Feet (ft)', toBase: (v) => v * 0.3048, fromBase: (v) => v / 0.3048 },
  in: { label: 'Inches (in)', toBase: (v) => v * 0.0254, fromBase: (v) => v / 0.0254 },
}, 'km', 'mi');

export const weightConverter = makeFocusedUnitTool({
  kg: { label: 'Kilograms (kg)', toBase: (v) => v, fromBase: (v) => v },
  g: { label: 'Grams (g)', toBase: (v) => v / 1000, fromBase: (v) => v * 1000 },
  lb: { label: 'Pounds (lb)', toBase: (v) => v * 0.45359237, fromBase: (v) => v / 0.45359237 },
  oz: { label: 'Ounces (oz)', toBase: (v) => v * 0.0283495, fromBase: (v) => v / 0.0283495 },
}, 'kg', 'lb');

export const temperatureConverter = makeFocusedUnitTool({
  C: { label: 'Celsius (°C)', toBase: (v) => v + 273.15, fromBase: (v) => v - 273.15 },
  F: { label: 'Fahrenheit (°F)', toBase: (v) => (v - 32) * (5 / 9) + 273.15, fromBase: (v) => (v - 273.15) * (9 / 5) + 32 },
  K: { label: 'Kelvin (K)', toBase: (v) => v, fromBase: (v) => v },
}, 'C', 'F');

export const speedConverter = makeFocusedUnitTool({
  kmh: { label: 'km/h', toBase: (v) => v / 3.6, fromBase: (v) => v * 3.6 },
  mph: { label: 'mph', toBase: (v) => v * 0.44704, fromBase: (v) => v / 0.44704 },
  ms: { label: 'm/s', toBase: (v) => v, fromBase: (v) => v },
  kn: { label: 'Knots (kn)', toBase: (v) => v * 0.514444, fromBase: (v) => v / 0.514444 },
}, 'kmh', 'mph');

export const volumeConverter = makeFocusedUnitTool({
  L: { label: 'Liters (L)', toBase: (v) => v, fromBase: (v) => v },
  mL: { label: 'Milliliters (mL)', toBase: (v) => v / 1000, fromBase: (v) => v * 1000 },
  gal: { label: 'Gallons (US)', toBase: (v) => v * 3.785411784, fromBase: (v) => v / 3.785411784 },
  cup: { label: 'Cups (US)', toBase: (v) => v * 0.236588, fromBase: (v) => v / 0.236588 },
  floz: { label: 'Fluid Ounces (US)', toBase: (v) => v * 0.0295735, fromBase: (v) => v / 0.0295735 },
}, 'L', 'gal');
