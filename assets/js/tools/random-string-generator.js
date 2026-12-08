import { el } from '../lib/dom.js';
import { clamp } from '../lib/format.js';
import { SHORT_ALPHABETS } from '../lib/identifiers.js';
import { randomString } from '../lib/random.js';
import { button, field, numberInput, resultActions, select, stack, textInput, textarea } from '../ui.js';

const PRESETS = {
  alnum: ['Alphanumeric (a-z, A-Z, 0-9)', '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'],
  lowerNum: ['Lowercase and digits (a-z, 0-9)', SHORT_ALPHABETS.all],
  clear: ['Clear (omits 0, 1, l, o, i)', SHORT_ALPHABETS.clear],
  hex: ['Hexadecimal (0-9, a-f)', '0123456789abcdef'],
  lower: ['Lowercase letters (a-z)', SHORT_ALPHABETS.lowercase],
  upper: ['Uppercase letters (A-Z)', SHORT_ALPHABETS.uppercase],
  digits: ['Digits only (0-9)', SHORT_ALPHABETS.digits],
  urlsafe: ['URL-safe (A-Z, a-z, 0-9, -_)', 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'],
  custom: ['Custom characters', ''],
};

export default {
  mount(root) {
    let preset = 'alnum';

    const presetSelect = select(Object.entries(PRESETS).map(([k, [label]]) => [k, label]), preset, (value) => {
      preset = value;
      customField.hidden = preset !== 'custom';
      generate();
    });
    const customInput = textInput('abcdef0123456789', {
      class: 'input input--mono',
      spellcheck: false,
      onInput: generate,
      'aria-label': 'Custom alphabet characters',
    });
    const customField = field('Custom characters', customInput, 'Duplicate characters are removed so each character has an equal chance.');
    customField.hidden = true;

    const lengthInput = numberInput(16, { min: 1, max: 256, step: 1, onInput: generate });
    const countInput = numberInput(10, { min: 1, max: 500, step: 1, onInput: generate });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const output = textarea({ readOnly: true, rows: 9, class: 'textarea textarea--output textarea--mono', 'aria-label': 'Generated strings' });
    const actions = resultActions({ getText: () => output.value, filename: 'random-strings.txt' });

    function generate() {
      const length = Math.round(clamp(Number(lengthInput.value) || 16, 1, 256));
      const count = Math.round(clamp(Number(countInput.value) || 10, 1, 500));
      const rawAlphabet = preset === 'custom' ? customInput.value : PRESETS[preset][1];
      const alphabet = [...new Set([...rawAlphabet])].join('');

      if (!alphabet.length) {
        output.value = '';
        actions.sync();
        status.textContent = 'Enter at least one character for the custom alphabet.';
        status.className = 'tool-status is-error';
        return;
      }

      const list = Array.from({ length: count }, () => randomString(alphabet, length));
      output.value = list.join('\n');
      actions.sync();
      const bits = (length * Math.log2(alphabet.length)).toFixed(1);
      status.textContent = `${count} ${count === 1 ? 'string' : 'strings'} of length ${length} from ${alphabet.length} characters (~${bits} bits each).`;
      status.className = 'tool-status';
    }

    root.append(stack(
      el('div', { class: 'grid-3' },
        field('Character set', presetSelect),
        field('Length (1 to 256)', lengthInput),
        field('How many (1 to 500)', countInput)),
      customField,
      el('div', { class: 'toolbar' },
        button('Generate', generate, { variant: 'primary', icon: 'refresh' })),
      status,
      field('Generated strings', output),
      actions.el,
    ));
    generate();
  },
};
