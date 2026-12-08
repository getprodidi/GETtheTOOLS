import { el } from '../lib/dom.js';
import { parseJson } from '../lib/json.js';
import { jsonToTypeScript } from '../lib/dev-helpers.js';
import { field, stack, textInput, textTool } from '../ui.js';

const SAMPLE = `{
  "orderId": "ORD-1042",
  "paid": true,
  "total": 149.5,
  "customer": {
    "name": "Sami Patel",
    "email": "sami@example.com"
  },
  "items": [
    { "sku": "BOOK-01", "qty": 2, "price": 74.75 }
  ]
}`;

export default {
  mount(root, ctx) {
    let rootName = 'Root';
    const nameIn = textInput(rootName, { placeholder: 'Root interface name', 'aria-label': 'Root type name', onInput: () => { rootName = nameIn.value.trim() || 'Root'; tool.run(); } });

    const tool = textTool({
      placeholder: 'Paste JSON payload',
      outputLabel: 'TypeScript interfaces',
      filename: 'types.ts',
      mime: 'text/plain;charset=utf-8',
      monoInput: true,
      openAccept: '.json,application/json,text/*',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Output naming'), field('Root interface name', nameIn)),
      transform(raw) {
        if (!raw.trim()) return '';
        const parsed = parseJson(raw);
        return jsonToTypeScript(parsed, rootName);
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE);
  },
};
