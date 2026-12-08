import { el } from '../lib/dom.js';
import { parseJson } from '../lib/json.js';
import { flattenJson, unflattenJson } from '../lib/dev-helpers.js';
import { field, segmented, textInput, textTool } from '../ui.js';

const SAMPLE = `{
  "app": {
    "name": "GETtheTOOLS",
    "ports": [8080, 8443]
  },
  "features": {
    "offline": true
  }
}`;

export default {
  mount(root, ctx) {
    let mode = 'flatten';
    let separator = '.';

    const modeSel = segmented('jf-mode', [['flatten', 'Flatten nested JSON'], ['unflatten', 'Unflatten dot-path JSON']], mode, (v) => { mode = v; tool.run(); }, { label: 'Direction' });
    const sepIn = textInput('.', { maxLength: 3, 'aria-label': 'Path separator', onInput: () => { separator = sepIn.value || '.'; tool.run(); } });

    const tool = textTool({
      placeholder: 'Paste JSON object',
      outputLabel: 'Transformed JSON',
      filename: () => (mode === 'flatten' ? 'flattened.json' : 'unflattened.json'),
      mime: 'application/json',
      monoInput: true,
      openAccept: '.json,application/json,text/*',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Key path options'), modeSel, field('Separator character', sepIn)),
      transform(raw) {
        if (!raw.trim()) return '';
        const parsed = parseJson(raw);
        const result = mode === 'flatten' ? flattenJson(parsed, { separator }) : unflattenJson(parsed, { separator });
        return JSON.stringify(result, null, 2);
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE);
  },
};
