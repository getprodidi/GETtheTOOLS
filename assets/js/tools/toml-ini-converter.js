import { el } from '../lib/dom.js';
import { parseIniEnv, toIniEnv } from '../lib/dev-helpers.js';
import { parseJson } from '../lib/json.js';
import { segmented, textTool } from '../ui.js';

const SAMPLE_INI = `# Server settings
PORT=8080
DEBUG=false

[database]
host = 127.0.0.1
pool = 10`;

export default {
  mount(root, ctx) {
    let mode = 'ini-to-json';
    const modeSel = segmented('cfg-mode', [
      ['ini-to-json', 'INI / .env -> JSON'],
      ['json-to-ini', 'JSON -> INI'],
      ['json-to-env', 'JSON -> .env'],
    ], mode, (v) => { mode = v; tool.run(); }, { label: 'Direction' });

    const tool = textTool({
      placeholder: 'Paste .env, .ini config, or JSON',
      outputLabel: 'Converted configuration',
      filename: () => (mode === 'ini-to-json' ? 'config.json' : mode === 'json-to-env' ? '.env' : 'config.ini'),
      monoInput: true,
      openAccept: '.ini,.env,.cfg,.conf,.json,text/*',
      sample: SAMPLE_INI,
      options: () => el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Conversion mode'), modeSel),
      transform(raw) {
        if (!raw.trim()) return '';
        if (mode === 'ini-to-json') return JSON.stringify(parseIniEnv(raw), null, 2);
        const obj = parseJson(raw);
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Expected a JSON object.');
        return toIniEnv(obj, mode === 'json-to-env' ? 'env' : 'ini');
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE_INI);
  },
};
