import { el } from '../lib/dom.js';
import { shortId } from '../lib/identifiers.js';
import { button, copyField, field, numberInput, resultActions, select, stack, stats, textInput, textarea } from '../ui.js';

const PRESETS = {
  nanoid: ['_-0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', 'URL-safe default (64 chars)'],
  alphanum: ['0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', 'Alphanumeric (62 chars)'],
  hex: ['0123456789abcdef', 'Hexadecimal (16 chars)'],
  clear: ['23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz', 'No lookalikes (56 chars)'],
  custom: ['', 'Custom alphabet'],
};

export default {
  mount(root) {
    let length = 21;
    let count = 10;
    let preset = 'nanoid';
    let alphabet = PRESETS.nanoid[0];

    const presetSel = select(Object.entries(PRESETS).map(([k, [, lbl]]) => [k, lbl]), preset, (v) => {
      preset = v;
      if (v !== 'custom') { alphabet = PRESETS[v][0]; alphaIn.value = alphabet; }
      generate();
    });
    const alphaIn = textInput(alphabet, {
      onInput: () => {
        preset = 'custom';
        presetSel.value = 'custom';
        alphabet = alphaIn.value;
        generate();
      },
      'aria-label': 'ID alphabet characters',
    });
    const lenIn = numberInput(length, { min: 4, max: 128, step: 1, onInput: () => { length = Math.max(4, Math.min(128, Number(lenIn.value) || 21)); generate(); } });
    const countIn = numberInput(count, { min: 1, max: 200, step: 1, onInput: () => { count = Math.max(1, Math.min(200, Number(countIn.value) || 10)); generate(); } });

    const singleField = copyField('Single Nano ID');
    const outArea = textarea({ rows: 8, mono: true, readOnly: true, 'aria-label': 'Generated Nano IDs' });
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const actions = resultActions({ getText: () => outArea.value, filename: 'nanoids.txt' });

    function generate() {
      const uniqueAlpha = [...new Set([...alphabet])].join('');
      if (uniqueAlpha.length < 2) {
        singleField.set('');
        outArea.value = '';
        statSlot.replaceChildren();
        actions.sync();
        status.textContent = 'Alphabet needs at least 2 distinct characters.';
        status.className = 'tool-status is-error';
        return;
      }
      const list = Array.from({ length: count }, () => shortId(length, uniqueAlpha));
      singleField.set(list[0]);
      outArea.value = list.join('\n');
      actions.sync();
      const bits = Math.log2(uniqueAlpha.length) * length;
      statSlot.replaceChildren(stats([
        ['ID length', `${length} chars`],
        ['Alphabet size', String(uniqueAlpha.length)],
        ['Entropy', `${bits.toFixed(1)} bits`],
      ]));
      status.textContent = `Generated ${list.length} cryptographically random Nano IDs.`;
      status.className = 'tool-status is-ok';
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'ID parameters'),
        el('div', { class: 'grid-3' }, field('Preset alphabet', presetSel), field('Length', lenIn), field('Batch count', countIn)),
        field('Alphabet characters', alphaIn)),
      el('div', { class: 'toolbar' },
        button('Regenerate', generate, { variant: 'primary', icon: 'refresh' }),
        actions.el),
      status,
      singleField.el,
      statSlot,
      field('Batch output', outArea),
    ));

    generate();
  },
};
