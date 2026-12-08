import { detectDelimiter, parseCSV, toJSON } from '../lib/csv.js';
import { el } from '../lib/dom.js';
import { checkbox, field, segmented, select, textTool } from '../ui.js';

const DELIMITERS = [['auto', 'Detect automatically'], [',', 'Comma (,)'], [';', 'Semicolon (;)'], ['\t', 'Tab'], ['|', 'Pipe (|)']];
const SAMPLE = 'name,role,city\nAda Lovelace,engineer,London\nGrace Hopper,admiral,New York\nAlan Turing,mathematician,Manchester';

const coerce = (value) => {
  if (value === '') return null;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (value === 'true' || value === 'false') return value === 'true';
  return value;
};

export default {
  mount(root, ctx) {
    const settings = { delimiter: 'auto', header: true, shape: 'objects', types: false };
    const summary = el('span', { class: 'muted' });
    const update = (key, value) => {
      settings[key] = value;
      tool.run();
    };
    let tool;
    tool = textTool({
      placeholder: 'name,city\nAda Lovelace,London', outputLabel: 'JSON', filename: 'data.json',
      mime: 'application/json', sample: SAMPLE, monoInput: true, openAccept: '.csv,.tsv,.txt,text/*',
      transform: (text) => {
        const delimiter = settings.delimiter === 'auto' ? detectDelimiter(text) : settings.delimiter;
        const { headers, rows } = parseCSV(text, { delimiter, header: settings.header });
        summary.textContent = `Delimiter: ${DELIMITERS.find(([value]) => value === delimiter)?.[1] ?? delimiter}.`;
        return toJSON(settings.types ? rows.map((row) => row.map(coerce)) : rows, {
          headers: settings.header ? headers : [], arrays: settings.shape === 'arrays',
        });
      },
      afterRun: ({ error }) => {
        if (error) summary.textContent = '';
      },
      options: () => el('div', { class: 'stack' },
        el('div', { class: 'row' },
          field('Delimiter', select(DELIMITERS, settings.delimiter, (value) => update('delimiter', value))),
          segmented('csv-shape', [['objects', 'Array of objects'], ['arrays', 'Array of arrays']], settings.shape, (value) => update('shape', value), { label: 'Shape' })),
        el('div', { class: 'checks' },
          checkbox('The first row holds the column names', true, (on) => update('header', on)),
          checkbox('Read numbers, true and false as values', false, (on) => update('types', on))),
        summary),
    });
    root.append(tool.el);
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
