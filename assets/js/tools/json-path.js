import { el } from '../lib/dom.js';
import { parseJson, JsonError, lineColumn } from '../lib/json.js';
import { measureJson, readPath } from '../lib/batch-12-json.js';
import { button, codeBlock, downloadText, field, openTextButton, stack, stats, textInput, textarea } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const SAMPLE = `{
  "store": {
    "name": "Northline Books",
    "books": [
      { "title": "Grid Systems", "author": "Mina Hartono", "price": 28 },
      { "title": "Local First", "author": "Sami Patel", "price": 19 },
      { "title": "Offline Web", "author": "Elena Chen", "price": 34 }
    ]
  }
}`;

export default {
  mount(root, ctx) {
    const jsonIn = textarea({
      value: ctx.text || SAMPLE, rows: 10, mono: true, placeholder: 'Paste JSON here', 'aria-label': 'JSON input', onInput: run,
    });
    const pathIn = textInput('$.store.books[*].title', {
      placeholder: 'e.g. $.store.books[0].title or $.store.books[*].price', 'aria-label': 'JSON path query', onInput: run,
    });
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const out = codeBlock('');

    const dlBtn = button('Download result JSON', () => out.pre.textContent && downloadText(out.pre.textContent, 'query-result.json', 'application/json'), { icon: 'download' });
    const sendBtn = button('Send to tool', () => out.pre.textContent && openSendTextDialog(out.pre.textContent), { icon: 'arrowRight' });
    dlBtn.disabled = sendBtn.disabled = true;

    function run() {
      if (!jsonIn.value.trim()) {
        out.pre.textContent = '';
        statSlot.replaceChildren();
        dlBtn.disabled = sendBtn.disabled = true;
        status.textContent = 'Paste JSON or open a .json file.';
        status.className = 'tool-status';
        return;
      }
      try {
        const parsed = parseJson(jsonIn.value);
        const metrics = measureJson(parsed);
        statSlot.replaceChildren(stats([
          ['Values', String(metrics.values)],
          ['Objects', String(metrics.objects)],
          ['Arrays', String(metrics.arrays)],
          ['Depth', String(metrics.depth)],
        ]));

        const query = pathIn.value.trim() || '$';
        const res = readPath(parsed, query);
        const formatted = JSON.stringify(res.value, null, 2);
        out.pre.textContent = formatted ?? String(res.value);
        dlBtn.disabled = sendBtn.disabled = false;
        status.textContent = res.wildcard ? `Matched ${res.count} items.` : 'Matched 1 value.';
        status.className = 'tool-status is-ok';
      } catch (err) {
        out.pre.textContent = '';
        dlBtn.disabled = sendBtn.disabled = true;
        const pos = err instanceof JsonError ? lineColumn(err.index, jsonIn.value) : null;
        status.textContent = `${err.message}${pos ? ` (line ${pos.line}, col ${pos.column})` : ''}`;
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      field('JSON path query (supports .key, [0], ["key"], [*])', pathIn),
      el('div', { class: 'toolbar' },
        button('$.store.books[*].title', () => { pathIn.value = '$.store.books[*].title'; run(); }, { size: 'sm' }),
        button('$.store.books[0]', () => { pathIn.value = '$.store.books[0]'; run(); }, { size: 'sm' }),
        button('$.store.name', () => { pathIn.value = '$.store.name'; run(); }, { size: 'sm' })),
      field('JSON input', jsonIn),
      el('div', { class: 'toolbar' },
        dlBtn,
        sendBtn,
        openTextButton((t) => { jsonIn.value = t; run(); }, { accept: '.json,application/json,text/*' }),
        button('Load example', () => { jsonIn.value = SAMPLE; pathIn.value = '$.store.books[*].title'; run(); }),
        button('Clear', () => { jsonIn.value = ''; run(); })),
      status,
      statSlot,
      out.el,
    ));

    if (ctx.files?.[0]) ctx.files[0].text().then((t) => { jsonIn.value = t; run(); });
    else run();
  },
};
