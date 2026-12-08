import { el } from '../lib/dom.js';
import { WORDS, pick, randomString } from '../lib/random.js';
import { button, checkbox, copyText, field, select, segmented, slider, stack, toast } from '../ui.js';

const SETS = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/',
};
const AMBIGUOUS = /[0O1lI|]/g;

function alphabetFor(settings) {
  let alphabet = Object.keys(SETS).filter((key) => settings.sets[key]).map((key) => SETS[key]).join('');
  return settings.avoid ? alphabet.replace(AMBIGUOUS, '') : alphabet;
}

/** Random characters, with every chosen character type represented when the length allows it. */
function randomPassword(settings) {
  const alphabet = alphabetFor(settings);
  const active = Object.keys(SETS).filter((key) => settings.sets[key]);
  if (!alphabet) return '';
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const value = randomString(alphabet, settings.length);
    const complete = active.every((key) => value.split('').some((char) => SETS[key].includes(char)));
    if (complete || settings.length < active.length) return value;
  }
  return randomString(alphabet, settings.length);
}

function passphrase(settings) {
  let words = Array.from({ length: settings.words }, () => pick(WORDS));
  if (settings.capitalize) words = words.map((word) => word[0].toUpperCase() + word.slice(1));
  const text = words.join(settings.separator);
  return settings.addNumber ? `${text}${pick(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'])}` : text;
}

function entropyBits(settings) {
  if (settings.mode === 'passphrase') {
    const bits = settings.words * Math.log2(WORDS.length);
    return settings.addNumber ? bits + Math.log2(10) : bits;
  }
  return settings.length * Math.log2(alphabetFor(settings).length || 1);
}

function strengthLabel(bits) {
  if (bits < 28) return 'very weak';
  if (bits < 36) return 'weak';
  if (bits < 60) return 'fair';
  if (bits < 128) return 'strong';
  return 'very strong';
}

export default {
  mount(root) {
    const settings = {
      mode: 'characters', length: 20, sets: { upper: true, lower: true, numbers: true, symbols: true }, avoid: false,
      words: 5, separator: '-', capitalize: true, addNumber: true,
    };

    const output = el('input', {
      class: 'input input--password', readOnly: true, spellcheck: false, 'aria-label': 'Generated password',
    });
    const detail = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const characterOptions = el('div', { class: 'stack' });
    const passphraseOptions = el('div', { class: 'stack' });

    const generate = () => {
      const value = settings.mode === 'passphrase' ? passphrase(settings) : randomPassword(settings);
      output.value = value;
      const bits = entropyBits(settings);
      detail.textContent = value
        ? `About ${Math.round(bits)} bits of entropy: ${strengthLabel(bits)}. ${settings.mode === 'passphrase' ? `${settings.words} words from a list of ${WORDS.length}.` : `${value.length} characters.`}`
        : 'Choose at least one character type.';
      detail.classList.toggle('is-error', !value);
      characterOptions.hidden = settings.mode !== 'characters';
      passphraseOptions.hidden = settings.mode !== 'passphrase';
    };

    characterOptions.replaceChildren(
      slider({ label: 'Length', min: 4, max: 64, value: settings.length, onInput: (value) => { settings.length = value; generate(); } }),
      el('div', { class: 'row' },
        checkbox('Uppercase (A–Z)', true, (on) => { settings.sets.upper = on; generate(); }),
        checkbox('Lowercase (a–z)', true, (on) => { settings.sets.lower = on; generate(); }),
        checkbox('Numbers (0–9)', true, (on) => { settings.sets.numbers = on; generate(); }),
        checkbox('Symbols (!@#$)', true, (on) => { settings.sets.symbols = on; generate(); })),
      checkbox('Avoid look-alike characters (0 O 1 l I |)', false, (on) => { settings.avoid = on; generate(); }),
    );

    passphraseOptions.replaceChildren(
      slider({ label: 'Words', min: 3, max: 12, value: settings.words, onInput: (value) => { settings.words = value; generate(); } }),
      field('Separator', select([['-', 'Dash (-)'], [' ', 'Space'], ['.', 'Dot (.)'], ['_', 'Underscore (_)'], ['+', 'Plus (+)']], settings.separator, (value) => {
        settings.separator = value;
        generate();
      })),
      checkbox('Capitalize each word', true, (on) => { settings.capitalize = on; generate(); }),
      checkbox('Add a number at the end', true, (on) => { settings.addNumber = on; generate(); }),
    );

    root.append(stack(
      segmented('password-mode', [['characters', 'Random characters'], ['passphrase', 'Passphrase']], settings.mode, (mode) => {
        settings.mode = mode;
        generate();
      }, { label: 'Type' }),
      characterOptions,
      passphraseOptions,
      el('div', { class: 'password-result' }, output),
      el('div', { class: 'toolbar' },
        button('Copy', async () => {
          const ok = await copyText(output.value);
          toast(ok ? 'Password copied' : 'Could not copy. Select the password and copy it manually.', ok ? 'ok' : 'error');
        }, { variant: 'primary', icon: 'copy' }),
        button('Generate again', generate, { icon: 'refresh' })),
      detail,
    ));
    generate();
  },
};
