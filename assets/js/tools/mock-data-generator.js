import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { generateMockDataset } from '../lib/data-gen.js';
import { jsonToTypeScript, rowsToSql } from '../lib/dev-helpers.js';
import { button, codeBlock, downloadText, field, numberInput, select, stack, textInput } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const PRESETS = {
  users: [{ name: 'id', type: 'id' }, { name: 'fullName', type: 'name' }, { name: 'email', type: 'email' }, { name: 'company', type: 'company' }, { name: 'city', type: 'city' }, { name: 'active', type: 'boolean' }],
  orders: [{ name: 'orderId', type: 'uuid' }, { name: 'customer', type: 'name' }, { name: 'amount', type: 'amount' }, { name: 'status', type: 'status' }, { name: 'orderDate', type: 'date' }],
};

export default {
  mount(root) {
    let fields = PRESETS.users.map((f) => ({ ...f }));
    let count = 15;
    let seed = 2026;
    let format = 'json';

    const presetSel = select([['users', 'Users schema'], ['orders', 'Orders schema']], 'users', (v) => {
      fields = PRESETS[v].map((f) => ({ ...f }));
      paintFields();
      generate();
    });
    const countIn = numberInput(count, { min: 1, max: 500, step: 1, onInput: () => { count = Math.max(1, Math.min(500, Number(countIn.value) || 15)); generate(); } });
    const seedIn = numberInput(seed, { min: 0, max: 999999, step: 1, onInput: () => { seed = Math.max(0, Number(seedIn.value) || 0); generate(); } });
    const fmtSel = select([['json', 'JSON array'], ['csv', 'CSV table'], ['sql', 'SQL INSERT'], ['ts', 'TypeScript + sample']], format, (v) => { format = v; generate(); });

    const fieldList = el('div', { class: 'stack' });
    const out = codeBlock('');
    let current = '';

    const TYPES = ['id', 'uuid', 'name', 'email', 'company', 'city', 'amount', 'date', 'boolean', 'status'];

    function paintFields() {
      fieldList.replaceChildren(...fields.map((f, idx) => (
        el('div', { class: 'grid-3', style: { alignItems: 'center' } },
          textInput(f.name, { onInput: (e) => { f.name = e.target.value.trim() || `col${idx + 1}`; generate(); }, 'aria-label': 'Field name' }),
          select(TYPES.map((t) => [t, t]), f.type, (v) => { f.type = v; generate(); }),
          button('Remove', () => { if (fields.length > 1) { fields.splice(idx, 1); paintFields(); generate(); } }, { size: 'sm', disabled: fields.length <= 1 }))
      )));
    }

    function generate() {
      const rows = generateMockDataset(fields, count, seed);
      if (format === 'json') {
        current = JSON.stringify(rows, null, 2);
      } else if (format === 'csv') {
        const headers = fields.map((f) => f.name);
        current = toCSV(headers, rows.map((r) => headers.map((h) => String(r[h] ?? ''))));
      } else if (format === 'sql') {
        const headers = fields.map((f) => f.name);
        current = rowsToSql({ table: 'mock_records', headers, rows: rows.map((r) => headers.map((h) => r[h])), includeCreate: true, batchSize: 20 });
      } else {
        current = `${jsonToTypeScript(rows[0], 'MockRecord')}\n\nexport const MOCK_DATA: MockRecord[] = ${JSON.stringify(rows.slice(0, 5), null, 2)};`;
      }
      out.pre.textContent = current;
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Dataset configuration'),
        el('div', { class: 'grid-2' }, field('Preset template', presetSel), field('Output format', fmtSel)),
        el('div', { class: 'grid-2' }, field('Row count (1-500)', countIn), field('Random seed', seedIn)),
        el('h4', { class: 'field__label', style: { marginTop: '8px' } }, 'Columns'),
        fieldList,
        el('div', { class: 'toolbar', style: { marginTop: '8px' } },
          button('Add column', () => { fields.push({ name: `field_${fields.length + 1}`, type: 'status' }); paintFields(); generate(); }, { size: 'sm' }),
          button('New seed', () => { seed = Math.floor(Math.random() * 900000) + 1; seedIn.value = String(seed); generate(); }, { size: 'sm' }))),
      el('div', { class: 'toolbar' },
        button('Download', () => {
          const ext = format === 'ts' ? 'ts' : format;
          downloadText(current, `mock-data.${ext}`);
        }, { variant: 'primary', icon: 'download' }),
        button('Send to tool', () => current && openSendTextDialog(current), { icon: 'arrowRight' })),
      out.el,
    ));

    paintFields();
    generate();
  },
};
