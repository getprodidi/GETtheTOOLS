import { el } from '../lib/dom.js';
import { parseJson } from '../lib/json.js';
import { inferSchema } from '../lib/batch-12-json.js';
import { checkbox, field, select, stack, textTool } from '../ui.js';

const SAMPLE = `{
  "id": "b6d8f204-8b5a-43e1-99e0-221a9e91b102",
  "email": "mina@example.com",
  "createdAt": "2026-12-05T10:30:00Z",
  "plan": "pro",
  "seats": 4,
  "active": true,
  "tags": ["design", "offline"]
}`;

export default {
  mount(root, ctx) {
    let draft = '2020-12';
    let requireAll = false;
    let allowExtra = true;
    let detectEnums = true;

    const draftSel = select([['2020-12', 'JSON Schema 2020-12'], ['draft-07', 'JSON Schema Draft 07']], draft, (v) => { draft = v; tool.run(); });
    const reqBox = checkbox('Mark every seen key as required', requireAll, (v) => { requireAll = v; tool.run(); });
    const extraBox = checkbox('Allow additionalProperties', allowExtra, (v) => { allowExtra = v; tool.run(); });
    const enumBox = checkbox('Infer short enum candidates inside arrays', detectEnums, (v) => { detectEnums = v; tool.run(); });

    const tool = textTool({
      placeholder: 'Paste a sample JSON document',
      outputLabel: 'Generated JSON Schema',
      filename: 'schema.json',
      mime: 'application/json',
      monoInput: true,
      openAccept: '.json,application/json,text/*',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Schema inference'),
        field('Draft dialect', draftSel),
        el('div', { class: 'grid-3' }, reqBox, extraBox, enumBox)),
      transform(raw) {
        if (!raw.trim()) return '';
        const parsed = parseJson(raw);
        return JSON.stringify(inferSchema(parsed, { draft, requireAll, allowExtra, enums: detectEnums }), null, 2);
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE);
  },
};
