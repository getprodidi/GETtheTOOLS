import { el } from '../lib/dom.js';
import { parseCSV } from '../lib/csv.js';
import { rowsToSql } from '../lib/dev-helpers.js';
import { parseJson } from '../lib/json.js';
import { checkbox, field, numberInput, select, textInput, textTool } from '../ui.js';

const SAMPLE = `[
  { "id": 1, "name": "Mina Hartono", "plan": "pro", "balance": 140.5, "active": true },
  { "id": 2, "name": "O'Hara Studio", "plan": "free", "balance": 0, "active": false }
]`;

export default {
  mount(root, ctx) {
    let tableName = 'users';
    let dialect = 'postgres';
    let includeCreate = true;
    let batchSize = 25;

    const tblIn = textInput(tableName, { placeholder: 'Table name', 'aria-label': 'SQL table name', onInput: () => { tableName = tblIn.value.trim() || 'records'; tool.run(); } });
    const dialectSel = select([
      ['postgres', 'PostgreSQL ("col")'],
      ['mysql', 'MySQL (`col`)'],
      ['sqlite', 'SQLite ("col")'],
      ['mssql', 'SQL Server ([col])'],
    ], dialect, (v) => { dialect = v; tool.run(); });
    const batchIn = numberInput(batchSize, { min: 1, max: 500, step: 1, onInput: () => { batchSize = Math.max(1, Number(batchIn.value) || 25); tool.run(); } });
    const createBox = checkbox('Include CREATE TABLE IF NOT EXISTS statement', includeCreate, (v) => { includeCreate = v; tool.run(); });

    const tool = textTool({
      placeholder: 'Paste a JSON array of objects OR CSV table with headers',
      outputLabel: 'SQL statements',
      filename: () => `${tableName}.sql`,
      monoInput: true,
      openAccept: '.json,.csv,.tsv,text/*',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'SQL target'),
        el('div', { class: 'grid-3' }, field('Table name', tblIn), field('Dialect', dialectSel), field('Rows per INSERT', batchIn)),
        createBox),
      transform(raw) {
        const s = raw.trim();
        if (!s) return '';
        let headers = [];
        let rows = [];
        if (s.startsWith('[') || s.startsWith('{')) {
          const parsed = parseJson(s);
          const list = Array.isArray(parsed) ? parsed : [parsed];
          if (!list.length || typeof list[0] !== 'object' || list[0] === null) throw new Error('Expected a JSON array of objects.');
          const keys = [];
          for (const item of list) if (item && typeof item === 'object') for (const k of Object.keys(item)) if (!keys.includes(k)) keys.push(k);
          headers = keys;
          rows = list.map((item) => keys.map((k) => {
            const v = item?.[k];
            return v && typeof v === 'object' ? JSON.stringify(v) : v;
          }));
        } else {
          const csvRes = parseCSV(s, { header: true });
          headers = csvRes.headers;
          rows = csvRes.rows;
        }
        return rowsToSql({ table: tableName, headers, rows, dialect, includeCreate, batchSize });
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE);
  },
};
