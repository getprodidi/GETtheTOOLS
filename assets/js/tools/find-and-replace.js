import { el } from '../lib/dom.js';
import { replaceText } from '../lib/text.js';
import { button, checkbox, field, openTextButton, resultActions, stack, textInput, textarea } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = { regex: false, ignoreCase: false, wholeWord: false };
    const input = textarea({ placeholder: 'Paste your text here', rows: 10, 'aria-label': 'Text', onInput: run });
    const find = textInput('', { placeholder: 'Find', onInput: run });
    const replacement = textInput('', { placeholder: 'Replace with', onInput: run });
    const output = textarea({ readOnly: true, rows: 10, class: 'textarea textarea--output', 'aria-label': 'Result' });
    const status = el('span', { class: 'tool-status', 'aria-live': 'polite' });
    const actions = resultActions({ getText: () => output.value, filename: 'replaced.txt' });
    const hint = el('p', { class: 'field__hint' }, 'Every occurrence is replaced.');

    function run() {
      if (!find.value) {
        output.value = '';
        status.textContent = 'Enter something to find.';
        status.className = 'tool-status';
      } else {
        try {
          const result = replaceText(input.value, find.value, replacement.value, settings);
          output.value = result.text;
          status.textContent = `${result.count} ${result.count === 1 ? 'replacement' : 'replacements'} made.`;
          status.className = 'tool-status is-ok';
        } catch (err) {
          output.value = '';
          status.textContent = err.message;
          status.className = 'tool-status is-error';
        }
      }
      actions.sync();
    }

    const toggle = (label, key) => checkbox(label, false, (on) => {
      settings[key] = on;
      hint.textContent = settings.regex
        ? 'The pattern is a regular expression. In the replacement, $1 inserts the first group and $<name> a named group.'
        : 'Every occurrence is replaced.';
      run();
    });

    const load = (text) => {
      input.value = text;
      run();
    };

    root.append(stack(
      field('Text', input),
      el('div', { class: 'grid-2' }, field('Find', find), field('Replace with', replacement)),
      el('div', { class: 'checks' }, toggle('Regular expression', 'regex'), toggle('Ignore letter case', 'ignoreCase'), toggle('Whole words only', 'wholeWord')),
      el('div', { class: 'toolbar' }, actions.el, openTextButton(load), button('Clear', () => load(''))),
      hint,
      field('Result', output),
      status,
    ));
    if (ctx.text) load(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(load);
  },
};
