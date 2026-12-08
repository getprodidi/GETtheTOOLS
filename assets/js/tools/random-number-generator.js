import { el } from '../lib/dom.js';
import { clamp } from '../lib/format.js';
import { randomInt } from '../lib/random.js';
import { button, checkbox, field, numberInput, resultActions, segmented, stack, textarea } from '../ui.js';

// Unbiased random BigInt in [0, span) using 64-bit cryptographic chunks.
function randomBigInt(span) {
  if (span <= 0x100000000n) return BigInt(randomInt(Number(span)));
  const bits = BigInt(span.toString(2).length);
  const bytesCount = Number((bits + 7n) / 8n);
  const limit = 1n << (BigInt(bytesCount) * 8n);
  const cutoff = limit - (limit % span);
  const buf = new Uint8Array(bytesCount);
  for (;;) {
    crypto.getRandomValues(buf);
    let val = 0n;
    for (const byte of buf) val = (val << 8n) | BigInt(byte);
    if (val < cutoff) return val % span;
  }
}

function pickUniqueIntegers(min, max, count) {
  const span = BigInt(max) - BigInt(min) + 1n;
  const swaps = new Map();
  const picked = [];
  for (let i = 0; i < count; i += 1) {
    const remaining = span - BigInt(i);
    const offset = randomBigInt(remaining);
    const chosen = swaps.get(offset) ?? offset;
    const tail = swaps.get(remaining - 1n) ?? (remaining - 1n);
    swaps.set(offset, tail);
    picked.push(Number(BigInt(min) + chosen));
  }
  return picked;
}

export default {
  mount(root) {
    const settings = { mode: 'int', unique: false, sort: false };

    const minInput = numberInput(1, { step: 'any', onInput: syncMode });
    const maxInput = numberInput(100, { step: 'any', onInput: syncMode });
    const countInput = numberInput(1, { min: 1, max: 1000, step: 1 });
    const decimalsInput = numberInput(2, { min: 1, max: 6, step: 1 });
    const uniqueBox = checkbox('No duplicates', false, (on) => { settings.unique = on; generate(); });
    const sortBox = checkbox('Sort results', false, (on) => { settings.sort = on; generate(); });
    const decimalsField = field('Decimal places (1 to 6)', decimalsInput);

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const hero = el('p', { class: 'unit-result' });
    const output = textarea({ readOnly: true, rows: 7, class: 'textarea textarea--output textarea--mono', 'aria-label': 'Generated numbers' });
    const actions = resultActions({ getText: () => output.value, filename: 'random-numbers.txt' });

    function syncMode() {
      const isDec = settings.mode === 'decimal';
      decimalsField.hidden = !isDec;
      uniqueBox.hidden = isDec;
    }

    function generate() {
      hero.replaceChildren();
      output.value = '';
      actions.sync();
      const report = (msg, err = false) => {
        status.textContent = msg;
        status.className = `tool-status${err ? ' is-error' : ''}`;
      };

      const rawMin = Number(minInput.value);
      const rawMax = Number(maxInput.value);
      const count = Math.round(clamp(Number(countInput.value) || 1, 1, 1000));
      countInput.value = String(count);

      if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
        return report('Enter valid numbers for both minimum and maximum.', true);
      }
      if (rawMin > rawMax) {
        return report('Minimum must be less than or equal to maximum.', true);
      }

      let values = [];
      if (settings.mode === 'int') {
        const min = Math.ceil(rawMin);
        const max = Math.floor(rawMax);
        if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
          return report('Whole-number bounds must be safe integers.', true);
        }
        if (min > max) {
          return report('There is no whole number between those bounds.', true);
        }
        const span = BigInt(max) - BigInt(min) + 1n;
        if (settings.unique && BigInt(count) > span) {
          return report('Cannot pick that many unique numbers from this range.', true);
        }
        values = settings.unique
          ? pickUniqueIntegers(min, max, count)
          : Array.from({ length: count }, () => Number(BigInt(min) + randomBigInt(span)));
      } else {
        const places = Math.round(clamp(Number(decimalsInput.value) || 2, 1, 6));
        decimalsInput.value = String(places);
        const factor = 10 ** places;
        const minScaled = Math.round(rawMin * factor);
        const maxScaled = Math.round(rawMax * factor);
        const span = BigInt(Math.max(0, maxScaled - minScaled)) + 1n;
        values = Array.from({ length: count }, () => Number(BigInt(minScaled) + randomBigInt(span)) / factor);
      }

      if (settings.sort) values.sort((a, b) => a - b);

      const places = settings.mode === 'decimal' ? Number(decimalsInput.value) : 0;
      const formatted = values.map((v) => (settings.mode === 'decimal' ? v.toFixed(places) : String(v)));
      if (formatted.length === 1) {
        hero.hidden = false;
        hero.append(el('strong', null, formatted[0]));
      } else {
        hero.hidden = true;
      }
      output.value = formatted.join('\n');
      actions.sync();
      report(`Generated ${formatted.length} ${formatted.length === 1 ? 'number' : 'numbers'} using the browser's cryptographic random source.`);
    }

    root.append(stack(
      segmented('rng-mode', [['int', 'Whole numbers'], ['decimal', 'Decimals']], settings.mode, (v) => {
        settings.mode = v;
        syncMode();
        generate();
      }, { label: 'Type' }),
      el('div', { class: 'grid-2' },
        field('Minimum', minInput),
        field('Maximum', maxInput),
        field('How many (1 to 1,000)', countInput),
        decimalsField),
      el('div', { class: 'checks' }, uniqueBox, sortBox),
      el('div', { class: 'toolbar' },
        button('Generate', generate, { variant: 'primary', icon: 'refresh' })),
      status,
      hero,
      field('Results', output),
      actions.el,
    ));
    syncMode();
    generate();
  },
};
