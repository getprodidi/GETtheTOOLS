import { el } from '../lib/dom.js';
import { estimateStrength } from '../lib/strength.js';
import { button, field, notice, stack, stats } from '../ui.js';

const CLASS_LABELS = {
  lowercase: 'Lowercase letters',
  uppercase: 'Uppercase letters',
  digits: 'Numbers',
  symbols: 'Symbols',
  other: 'Other characters',
};

export default {
  mount(root) {
    let visible = false;

    const input = el('input', {
      class: 'input input--password',
      type: 'password',
      placeholder: 'Type a password to estimate its strength',
      autocomplete: 'off',
      spellcheck: false,
      'aria-label': 'Password',
      onInput: render,
    });

    const toggle = button('Show', () => {
      visible = !visible;
      input.type = visible ? 'text' : 'password';
      toggle.textContent = visible ? 'Hide' : 'Show';
      toggle.setAttribute('aria-pressed', String(visible));
    }, { icon: 'eye', 'aria-pressed': 'false' });

    const bars = Array.from({ length: 5 }, () => el('span'));
    const meter = el('div', { class: 'strength-meter', 'data-score': '0', 'aria-hidden': 'true' }, bars);
    const labelLine = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const summary = el('div');
    const details = el('div', { class: 'stack' });

    function render() {
      const value = input.value;
      if (!value) {
        meter.dataset.score = '0';
        bars.forEach((bar) => bar.classList.remove('is-on'));
        labelLine.textContent = 'Enter a password above. Everything stays on this device.';
        labelLine.className = 'tool-status';
        summary.replaceChildren();
        details.replaceChildren();
        return;
      }

      const result = estimateStrength(value);
      meter.dataset.score = String(result.score);
      bars.forEach((bar, index) => bar.classList.toggle('is-on', index <= result.score));

      labelLine.textContent = `${result.label}: about ${Math.round(result.entropy)} bits of estimated entropy.`;
      labelLine.className = result.score >= 3 ? 'tool-status is-ok' : result.score <= 1 ? 'tool-status is-error' : 'tool-status';

      summary.replaceChildren(stats([
        ['Rating', result.label],
        ['Length', `${result.length}`],
        ['Estimated entropy', `${Math.round(result.entropy)} bits`],
        ['Throttled online (100/s)', result.online],
        ['Fast offline hash (10B/s)', result.offline],
      ]));

      const parts = [];
      if (result.classes.length) {
        parts.push(el('p', { class: 'muted' }, `Character sets used: ${result.classes.map((c) => CLASS_LABELS[c] || c).join(', ')}.`));
      }
      for (const warning of result.warnings) {
        parts.push(notice(warning, 'warn'));
      }
      if (result.suggestions.length) {
        parts.push(el('div', { class: 'options' },
          el('h3', { class: 'options__title' }, 'Ways to make it stronger'),
          el('ul', { style: { paddingLeft: '1.25rem', display: 'grid', gap: '4px' } },
            result.suggestions.map((tip) => el('li', null, tip)))));
      }
      details.replaceChildren(...parts);
    }

    root.append(stack(
      field('Password', el('div', { class: 'row', style: { flexWrap: 'nowrap' } },
        el('div', { style: { flex: '1 1 auto' } }, input),
        toggle)),
      meter,
      labelLine,
      summary,
      details,
    ));
    render();
  },
};
