import { convertNumber } from '../lib/base.js';
import { el } from '../lib/dom.js';
import { copyField, field, numberInput, stack, textInput } from '../ui.js';

const COMMON = [['2', 'Binary'], ['8', 'Octal'], ['10', 'Decimal'], ['16', 'Hexadecimal']];

export default {
  mount(root, ctx) {
    const input = textInput('', {
      placeholder: '255', class: 'input input--wide input--mono', spellcheck: false, onInput: render, 'aria-label': 'Number',
    });
    const from = numberInput(10, { min: 2, max: 36, step: 1, onInput: render, 'aria-label': 'From base' });
    const to = numberInput(36, { min: 2, max: 36, step: 1, onInput: render, 'aria-label': 'To base' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const rows = COMMON.map(([base, name]) => ({ base: Number(base), field: copyField(`${name} (base ${base})`) }));
    const custom = copyField('Base 36');

    function render() {
      const text = input.value.trim();
      const source = Number(from.value);
      const target = Number(to.value);
      const validBase = (base) => Number.isInteger(base) && base >= 2 && base <= 36;
      // The extra row is for a target base that is not one of the four common ones.
      const useCustom = validBase(target) && !rows.some((row) => row.base === target);
      const outputs = useCustom ? [...rows, { base: target, field: custom }] : rows;
      for (const row of rows) row.field.set('');
      custom.set('');
      custom.setLabel(`Base ${target}`);
      custom.el.hidden = !useCustom;

      const report = (message, error = false) => {
        status.textContent = message;
        status.className = `tool-status${error ? ' is-error' : ''}`;
      };
      if (!text) return report('Enter a number.');
      if (!validBase(source) || !validBase(target)) return report('Bases must be whole numbers from 2 to 36.', true);
      try {
        for (const row of outputs) row.field.set(convertNumber(text, source, row.base));
        report('Above 9, letters stand for values: a is 10, b is 11, and so on to z for 35.');
      } catch (err) {
        report(err.message, true);
      }
    }

    root.append(stack(
      el('div', { class: 'row' }, field('Number', input), field('From base (2 to 36)', from), field('To base (2 to 36)', to)),
      status,
      el('div', { class: 'stack' }, ...rows.map((row) => row.field.el), custom.el),
    ));
    if (ctx.text) {
      input.value = ctx.text.trim();
      render();
    }
  },
};
