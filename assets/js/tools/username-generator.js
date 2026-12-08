import { el } from '../lib/dom.js';
import { clamp } from '../lib/format.js';
import { WORDS, pick, randomInt } from '../lib/random.js';
import { button, checkbox, copyWithToast, field, numberInput, resultActions, select, slider, stack, textInput, textarea } from '../ui.js';

const ADJECTIVES = [
  'able', 'amber', 'bright', 'brisk', 'calm', 'clear', 'clever', 'crisp', 'curious', 'daring',
  'deep', 'eager', 'early', 'easy', 'ember', 'fair', 'fast', 'fine', 'fleet', 'fresh',
  'gentle', 'glad', 'golden', 'grand', 'green', 'happy', 'hardy', 'honest', 'humble', 'keen',
  'kind', 'lively', 'lucky', 'lunar', 'merry', 'mighty', 'mild', 'mint', 'modern', 'neat',
  'nimble', 'noble', 'north', 'open', 'patient', 'plain', 'playful', 'prime', 'proud', 'pure',
  'quick', 'quiet', 'rapid', 'ready', 'real', 'rich', 'rosy', 'round', 'rustic', 'safe',
  'sharp', 'silent', 'silver', 'simple', 'smart', 'smooth', 'snowy', 'solar', 'solid', 'sound',
  'spare', 'spry', 'steady', 'still', 'stout', 'sunny', 'sure', 'sweet', 'swift', 'tall',
  'tidy', 'true', 'urban', 'vast', 'vivid', 'warm', 'west', 'wild', 'wise', 'witty', 'young',
];

const cap = (word) => (word ? word[0].toUpperCase() + word.slice(1) : '');

export default {
  mount(root, ctx) {
    let separator = '_';
    let addNumbers = true;
    let lowercase = true;
    let maxLength = 16;

    const keywordInput = textInput('', { placeholder: 'Optional word or name, e.g. pixel', onInput: generate });
    const countInput = numberInput(12, { min: 5, max: 30, step: 1 });
    const tags = el('div', { class: 'tag-list' });
    const output = textarea({ readOnly: true, rows: 6, class: 'textarea textarea--output textarea--mono', 'aria-label': 'Generated usernames' });
    const actions = resultActions({ getText: () => output.value, filename: 'usernames.txt' });

    function makeOne(seedWord) {
      const adj = pick(ADJECTIVES);
      const noun = pick(WORDS);
      let parts;
      if (seedWord) {
        parts = randomInt(2) === 0 ? [adj, seedWord] : [seedWord, noun];
      } else {
        parts = [adj, noun];
      }
      if (!lowercase) parts = parts.map(cap);
      else parts = parts.map((p) => p.toLowerCase());

      let handle = parts.join(separator);
      const suffix = addNumbers ? String(10 + randomInt(90)) : '';
      if (handle.length + suffix.length > maxLength) {
        const room = Math.max(4, maxLength - suffix.length);
        handle = handle.slice(0, room).replace(/[_.-]+$/, '');
      }
      return `${handle}${suffix}`;
    }

    function generate() {
      const seed = keywordInput.value.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14);
      const total = Math.round(clamp(Number(countInput.value) || 12, 5, 30));
      countInput.value = String(total);

      const results = new Set();
      let guard = 0;
      while (results.size < total && guard < 200) {
        guard += 1;
        const candidate = makeOne(seed);
        if (candidate.length >= 3) results.add(candidate);
      }

      const list = [...results];
      tags.replaceChildren(...list.map((name) => el('button', {
        type: 'button',
        class: 'tag',
        onClick: () => copyWithToast(name),
      }, name)));
      output.value = list.join('\n');
      actions.sync();
    }

    root.append(stack(
      el('div', { class: 'grid-3' },
        field('Keyword or name', keywordInput),
        field('Separator', select([['', 'None'], ['_', 'Underscore (_)'], ['.', 'Dot (.)'], ['-', 'Dash (-)']], separator, (v) => {
          separator = v;
          generate();
        })),
        field('How many (5 to 30)', countInput)),
      slider({
        label: 'Maximum length', min: 8, max: 24, step: 1, value: maxLength,
        format: (v) => `${v} chars`,
        onInput: (v) => { maxLength = v; generate(); },
      }),
      el('div', { class: 'checks' },
        checkbox('Add two-digit numbers', true, (on) => { addNumbers = on; generate(); }),
        checkbox('Keep lowercase', true, (on) => { lowercase = on; generate(); })),
      el('div', { class: 'toolbar' },
        button('Generate', generate, { variant: 'primary', icon: 'refresh' })),
      el('p', { class: 'field__hint' }, 'Click any username to copy it.'),
      tags,
      field('All usernames', output),
      actions.el,
    ));

    if (ctx.text) keywordInput.value = ctx.text.trim();
    generate();
  },
};
