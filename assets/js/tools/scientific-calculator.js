import { el } from '../lib/dom.js';
import { evaluateExpression } from '../lib/calc.js';
import { button, copyField, field, segmented, stack, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    let angleMode = 'deg';
    let lastAns = 0;
    const history = [];

    const exprIn = textInput(ctx.text || 'sin(30) * 2 + sqrt(144) / 3 - 5!', {
      placeholder: 'Enter expression, e.g. 2 * pi * 8, log(1000), nCr(10, 3)',
      'aria-label': 'Math expression',
      onInput: evaluateNow,
    });
    const modeSel = segmented('sc-angle', [['deg', 'Degrees (DEG)'], ['rad', 'Radians (RAD)']], angleMode, (v) => { angleMode = v; evaluateNow(); }, { label: 'Trig angle unit' });
    const resultField = copyField('Result');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const histSlot = el('div', { class: 'stack' });

    function insertToken(tok) {
      const start = exprIn.selectionStart ?? exprIn.value.length;
      const end = exprIn.selectionEnd ?? start;
      exprIn.value = exprIn.value.slice(0, start) + tok + exprIn.value.slice(end);
      exprIn.focus();
      exprIn.setSelectionRange(start + tok.length, start + tok.length);
      evaluateNow();
    }

    function commitHistory() {
      const val = evaluateNow();
      if (val === null) return;
      lastAns = val;
      history.unshift(`${exprIn.value.trim()} = ${val}`);
      if (history.length > 10) history.pop();
      paintHistory();
    }

    function paintHistory() {
      histSlot.replaceChildren(...(history.length
        ? [el('span', { class: 'field__label' }, 'Recent evaluations'), ...history.map((h) => el('button', {
          class: 'chip', type: 'button',
          onClick: () => { exprIn.value = h.split(' = ')[0]; evaluateNow(); },
        }, h))]
        : []));
    }

    function evaluateNow() {
      const raw = exprIn.value.trim();
      if (!raw) {
        resultField.set('');
        status.textContent = 'Enter a math expression or tap buttons below.';
        status.className = 'tool-status';
        return null;
      }
      try {
        const res = evaluateExpression(raw, { deg: angleMode === 'deg', ans: lastAns });
        const fmt = Number.isInteger(res) ? String(res) : Number(res.toPrecision(12)).toString();
        resultField.set(fmt);
        status.textContent = `Evaluated (${angleMode.toUpperCase()})`;
        status.className = 'tool-status is-ok';
        return res;
      } catch (err) {
        resultField.set('');
        status.textContent = err.message;
        status.className = 'tool-status is-error';
        return null;
      }
    }

    const keys = [
      'sin(', 'cos(', 'tan(', 'asin(', 'acos(', 'atan(',
      'sqrt(', 'cbrt(', 'log(', 'ln(', 'log2(', 'exp(',
      'nCr(', 'nPr(', '!', '^', 'pi', 'e', 'ans', '(', ')', '%',
    ];
    const keypad = el('div', { class: 'chips' }, keys.map((k) => (
      button(k.replace('(', ''), () => insertToken(k), { class: 'chip', size: 'sm' })
    )));

    exprIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commitHistory(); } });

    root.append(stack(
      field('Expression (Press Enter to save to history)', exprIn),
      el('div', { class: 'toolbar' },
        button('Equals (=)', commitHistory, { variant: 'primary' }),
        button('Clear', () => { exprIn.value = ''; evaluateNow(); })),
      resultField.el,
      status,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Functions & Constants'), modeSel, keypad),
      histSlot,
    ));

    evaluateNow();
  },
};
