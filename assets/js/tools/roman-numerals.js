import { el } from '../lib/dom.js';
import { fromRoman, toRoman } from '../lib/calc.js';
import { copyField, field, segmented, stack, table, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    let mode = 'to-roman';
    const modeSel = segmented('rom-mode', [['to-roman', 'Number -> Roman'], ['from-roman', 'Roman -> Number']], mode, (v) => {
      mode = v;
      inp.value = v === 'to-roman' ? '2026' : 'MCMXCIV';
      update();
    }, { label: 'Direction' });

    const inp = textInput(ctx.text || '2026', {
      placeholder: 'Enter integer 1..3999 or Roman numeral like XIV',
      'aria-label': 'Input number or Roman numeral',
      onInput: update,
    });
    const outField = copyField('Result');
    const stepSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function update() {
      const raw = inp.value.trim();
      if (!raw) {
        outField.set(''); stepSlot.replaceChildren();
        status.textContent = 'Enter a whole number (1-3999) or Roman numeral.';
        status.className = 'tool-status';
        return;
      }
      try {
        if (mode === 'to-roman') {
          const n = Number(raw);
          const res = toRoman(n);
          outField.set(res.roman);
          stepSlot.replaceChildren(table(['Symbol', 'Value'], res.steps.map((s) => s.split(' = '))));
          status.textContent = `${n} = ${res.roman}`;
          status.className = 'tool-status is-ok';
        } else {
          const num = fromRoman(raw);
          outField.set(String(num));
          const steps = toRoman(num).steps;
          stepSlot.replaceChildren(table(['Symbol', 'Value'], steps.map((s) => s.split(' = '))));
          status.textContent = `${raw.toUpperCase()} = ${num}`;
          status.className = 'tool-status is-ok';
        }
      } catch (err) {
        outField.set(''); stepSlot.replaceChildren();
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Roman numeral converter'), modeSel, field('Input value', inp)),
      status,
      outField.el,
      stepSlot,
    ));
    update();
  },
};
