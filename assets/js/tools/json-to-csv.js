import { jsonToTable, toCSV } from '../lib/csv.js';
import { parseJson } from '../lib/json.js';
import { el } from '../lib/dom.js';
import { checkbox, field, select, textTool } from '../ui.js';

const DELIMITERS = [[',', 'Comma (,)'], [';', 'Semicolon (;)'], ['\t', 'Tab'], ['|', 'Pipe (|)']];
const SAMPLE = '[\n  { "name": "Ada Lovelace", "born": 1815, "field": "mathematics" },\n  { "name": "Grace Hopper", "born": 1906, "field": "programming" }\n]';

export default {
  mount(root, ctx) {
    const settings = { delimiter: ',', headerRow: true };
    const summary = el('span', { class: 'muted' });
    const update = (key, value) => {
      settings[key] = value;
      tool.run();
    };
    let tool;
    tool = textTool({
      placeholder: 'Paste a JSON array of objects', outputLabel: 'CSV', filename: 'data.csv', sample: SAMPLE,
      monoInput: true, openAccept: '.json,application/json',
      transform: (text) => {
        const { headers, rows } = jsonToTable(parseJson(text), { headerRow: settings.headerRow });
        summary.textContent = `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}, ${headers.length} ${headers.length === 1 ? 'column' : 'columns'}.`;
        return toCSV(rows, { delimiter: settings.delimiter, headers });
      },
      afterRun: ({ error }) => {
        if (error) summary.textContent = '';
      },
      options: () => el('div', { class: 'row' },
        field('Delimiter', select(DELIMITERS, settings.delimiter, (value) => update('delimiter', value))),
        checkbox('For an array of arrays, the first row is the header', true, (on) => update('headerRow', on)),
        summary),
    });
    root.append(tool.el);
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
