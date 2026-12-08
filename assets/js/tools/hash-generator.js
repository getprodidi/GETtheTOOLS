import { el } from '../lib/dom.js';
import { button, checkbox, copyField, field, notice, openTextButton, stack, textInput, textarea } from '../ui.js';

const ALGOS = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

export default {
  mount(root, ctx) {
    let uppercase = false;
    let runId = 0;
    const latest = new Map();

    const input = textarea({
      value: '', mono: true, rows: 6, placeholder: 'Type or paste text to hash',
      onInput: compute, 'aria-label': 'Input text',
    });
    const compareInput = textInput('', {
      placeholder: 'Optional: paste an expected hash to check for a match',
      class: 'input input--mono',
      spellcheck: false,
      onInput: checkMatch,
    });
    const upperBox = checkbox('Uppercase hexadecimal', false, (on) => {
      uppercase = on;
      paintDigests();
    });
    const fields = Object.fromEntries(ALGOS.map((algo) => [algo, copyField(algo)]));
    const matchSlot = el('div');

    function paintDigests() {
      for (const algo of ALGOS) {
        const val = latest.get(algo) ?? '';
        fields[algo].set(uppercase ? val.toUpperCase() : val);
      }
      checkMatch();
    }

    function checkMatch() {
      matchSlot.replaceChildren();
      const target = compareInput.value.trim().toLowerCase();
      if (!target) return;
      const hit = ALGOS.find((algo) => latest.get(algo) === target);
      matchSlot.append(hit
        ? notice(`Matches the ${hit} digest.`, 'ok')
        : notice('Does not match any of the digests above.', 'error'));
    }

    async function compute() {
      const id = ++runId;
      const bytes = new TextEncoder().encode(input.value);
      const results = await Promise.all(ALGOS.map(async (algo) => [algo, hex(await crypto.subtle.digest(algo, bytes))]));
      if (id !== runId) return;
      for (const [algo, digest] of results) latest.set(algo, digest);
      paintDigests();
    }

    root.append(stack(
      field('Text', input),
      el('div', { class: 'toolbar' },
        openTextButton((text) => { input.value = text; compute(); }, { accept: '.txt,.json,.csv,text/*' }),
        button('Clear', () => { input.value = ''; compute(); input.focus(); }),
        el('span', { class: 'toolbar__spacer' }),
        upperBox),
      el('div', { class: 'stack' }, ...ALGOS.map((algo) => fields[algo].el)),
      field('Compare with expected hash', compareInput),
      matchSlot,
    ));

    if (ctx.text) input.value = ctx.text;
    else if (ctx.files.length) {
      ctx.files[0].text().then((text) => {
        input.value = text;
        compute();
      });
    }
    compute();
  },
};
