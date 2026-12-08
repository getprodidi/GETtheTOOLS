import { el } from '../lib/dom.js';
import { percentChange, percentOf, whatPercent } from '../lib/finance.js';
import { formatNumber } from '../lib/format.js';
import { copyField, field, numberInput, panel, stack } from '../ui.js';

const fmt = (value) => (Number.isFinite(value) ? formatNumber(value, 4) : '–');

export default {
  mount(root) {
    // 1. What is X% of Y?
    const p1 = numberInput(15, { step: 'any', onInput: update1 });
    const v1 = numberInput(200, { step: 'any', onInput: update1 });
    const r1 = copyField('Result');
    function update1() {
      const a = Number(p1.value);
      const b = Number(v1.value);
      r1.set(p1.value !== '' && v1.value !== '' && Number.isFinite(a) && Number.isFinite(b) ? fmt(percentOf(a, b)) : '');
    }

    // 2. X is what percent of Y?
    const x2 = numberInput(45, { step: 'any', onInput: update2 });
    const y2 = numberInput(180, { step: 'any', onInput: update2 });
    const r2 = copyField('Percentage');
    const s2 = el('p', { class: 'field__hint' });
    function update2() {
      const a = Number(x2.value);
      const b = Number(y2.value);
      if (x2.value === '' || y2.value === '' || !Number.isFinite(a) || !Number.isFinite(b)) {
        r2.set('');
        s2.textContent = '';
        return;
      }
      if (b === 0) {
        r2.set('');
        s2.textContent = 'The whole value cannot be 0.';
        return;
      }
      s2.textContent = '';
      r2.set(`${fmt(whatPercent(a, b))}%`);
    }

    // 3. Percentage change from X to Y
    const from3 = numberInput(120, { step: 'any', onInput: update3 });
    const to3 = numberInput(150, { step: 'any', onInput: update3 });
    const r3 = copyField('Change');
    const s3 = el('p', { class: 'field__hint' });
    function update3() {
      const a = Number(from3.value);
      const b = Number(to3.value);
      if (from3.value === '' || to3.value === '' || !Number.isFinite(a) || !Number.isFinite(b)) {
        r3.set('');
        s3.textContent = '';
        return;
      }
      if (a === 0) {
        r3.set('');
        s3.textContent = 'Starting value cannot be 0.';
        return;
      }
      const change = percentChange(a, b);
      const word = change > 0 ? 'increase' : change < 0 ? 'decrease' : 'no change';
      r3.set(`${change > 0 ? '+' : ''}${fmt(change)}%`);
      s3.textContent = `${word} (${fmt(b - a)} difference)`;
    }

    // 4. Increase or decrease Y by X%
    const base4 = numberInput(100, { step: 'any', onInput: update4 });
    const pct4 = numberInput(20, { step: 'any', onInput: update4 });
    const r4Inc = copyField('Increased (+)');
    const r4Dec = copyField('Decreased (−)');
    function update4() {
      const base = Number(base4.value);
      const pct = Number(pct4.value);
      if (base4.value === '' || pct4.value === '' || !Number.isFinite(base) || !Number.isFinite(pct)) {
        r4Inc.set('');
        r4Dec.set('');
        return;
      }
      const delta = percentOf(pct, base);
      r4Inc.set(fmt(base + delta));
      r4Dec.set(fmt(base - delta));
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        panel('What is X% of Y?', stack(
          el('div', { class: 'row' }, field('Percent (%)', p1), field('Of value', v1)),
          r1.el)),
        panel('X is what percent of Y?', stack(
          el('div', { class: 'row' }, field('Part (X)', x2), field('Whole (Y)', y2)),
          r2.el,
          s2)),
        panel('Percentage change', stack(
          el('div', { class: 'row' }, field('From', from3), field('To', to3)),
          r3.el,
          s3)),
        panel('Increase or decrease by %', stack(
          el('div', { class: 'row' }, field('Value', base4), field('By percent (%)', pct4)),
          r4Inc.el,
          r4Dec.el))),
    ));

    update1();
    update2();
    update3();
    update4();
  },
};
