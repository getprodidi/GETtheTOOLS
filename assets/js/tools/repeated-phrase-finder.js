import { el } from '../lib/dom.js';
import { repeatedPhrases } from '../lib/data-gen.js';
import { toCSV } from '../lib/csv.js';
import { button, downloadText, field, numberInput, openTextButton, stack, table, textarea } from '../ui.js';

const SAMPLE = `Our local workspace runs offline in your browser. Because the local workspace keeps every file in memory, your browser never sends files over the network. You can repeat a phrase intentionally to review writing variety.`;

export default {
  mount(root, ctx) {
    const input = textarea({ value: ctx.text || SAMPLE, rows: 7, placeholder: 'Paste an article, essay, or transcript', 'aria-label': 'Text input', onInput: analyze });
    const minW = numberInput(2, { min: 2, max: 6, step: 1, onInput: analyze });
    const maxW = numberInput(4, { min: 2, max: 7, step: 1, onInput: analyze });
    const minCount = numberInput(2, { min: 2, max: 20, step: 1, onInput: analyze });

    const tableSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    let lastPhrases = [];
    const csvBtn = button('Download CSV', () => {
      if (!lastPhrases.length) return;
      downloadText(toCSV(['Phrase', 'Words', 'Occurrences'], lastPhrases.map((p) => [p.phrase, p.words, p.count])), 'repeated-phrases.csv', 'text/csv;charset=utf-8');
    }, { icon: 'download' });
    csvBtn.disabled = true;

    function analyze() {
      const a = Math.max(2, Math.min(6, Number(minW.value) || 2));
      const b = Math.max(a, Math.min(7, Number(maxW.value) || 4));
      const c = Math.max(2, Number(minCount.value) || 2);
      if (!input.value.trim()) {
        lastPhrases = []; csvBtn.disabled = true;
        tableSlot.replaceChildren();
        status.textContent = 'Paste text to scan for repeated multi-word phrases.';
        status.className = 'tool-status';
        return;
      }
      lastPhrases = repeatedPhrases(input.value, { minWords: a, maxWords: b, minCount: c });
      csvBtn.disabled = !lastPhrases.length;
      if (!lastPhrases.length) {
        tableSlot.replaceChildren(el('p', { class: 'muted' }, `No ${a}-${b} word phrases appear ${c}+ times.`));
        status.textContent = 'No repeated phrases found.';
        status.className = 'tool-status';
        return;
      }
      tableSlot.replaceChildren(table(['Repeated phrase', 'Word length', 'Occurrences'], lastPhrases.map((p) => [p.phrase, String(p.words), String(p.count)])));
      status.textContent = `Found ${lastPhrases.length} repeated phrases.`;
      status.className = 'tool-status is-ok';
    }

    root.append(stack(
      input,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Phrase bounds'),
        el('div', { class: 'grid-3' }, field('Min words', minW), field('Max words', maxW), field('Min count', minCount))),
      el('div', { class: 'toolbar' },
        csvBtn,
        openTextButton((t) => { input.value = t; analyze(); }, { accept: '.txt,.md,text/*' }),
        button('Load example', () => { input.value = SAMPLE; analyze(); }),
        button('Clear', () => { input.value = ''; analyze(); })),
      status,
      tableSlot,
    ));
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => { input.value = t; analyze(); });
    else analyze();
  },
};
