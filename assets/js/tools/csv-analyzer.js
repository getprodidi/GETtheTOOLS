import { el } from '../lib/dom.js';
import { describeNumbers, numericValues, profileColumn, scanCsv, topValues } from '../lib/batch-12-csv.js';
import { delimiterName, readTable } from '../lib/batch-12-csvui.js';
import { button, notice, openTextButton, stack, stats, table, textarea } from '../ui.js';

const SAMPLE = `order_id,region,amount,status,order_date
1001,North,145.50,paid,2026-10-01
1002,South,89.00,paid,2026-10-03
1003,North,210.00,pending,2026-10-05
1004,West,,paid,2026-10-06
1005,North,1240.00,paid,2026-10-08
1006,East,92.25,refunded,2026-10-09`;

export default {
  mount(root, ctx) {
    const input = textarea({ value: ctx.text || SAMPLE, rows: 7, mono: true, placeholder: 'Paste CSV/TSV text here', 'aria-label': 'CSV source', onInput: analyze });
    const statSlot = el('div');
    const scanSlot = el('div');
    const colTableSlot = el('div');
    const numTableSlot = el('div');

    function analyze() {
      const raw = input.value.trim();
      if (!raw) {
        statSlot.replaceChildren(); scanSlot.replaceChildren(); colTableSlot.replaceChildren(); numTableSlot.replaceChildren();
        return;
      }
      const parsed = readTable(raw, { delimiter: 'auto', header: true });
      const scan = scanCsv(raw, parsed.delimiter);
      const colWidths = new Set(scan.records.map((r) => r.cells));

      statSlot.replaceChildren(stats([
        ['Rows', String(parsed.rows.length)],
        ['Columns', String(parsed.headers.length)],
        ['Delimiter', delimiterName(parsed.delimiter)],
        ['Scan warnings', String(scan.problems.length)],
      ]));

      scanSlot.replaceChildren(...(scan.problems.length
        ? scan.problems.slice(0, 4).map((p) => notice(`Line ${p.line}, col ${p.column}: ${p.message}`, p.severity === 'error' ? 'error' : 'warn'))
        : colWidths.size > 1
          ? [notice('Ragged column counts detected across lines.', 'warn')]
          : [notice('Structure check clean: uniform column count and balanced quotes.', 'ok')]));

      const colRows = [];
      const numRows = [];

      parsed.headers.forEach((hdr, ci) => {
        const colCells = parsed.rows.map((r) => r[ci] ?? '');
        const prof = profileColumn(colCells);
        const top = topValues(colCells, 2).map((x) => `${x.value} (${x.count})`).join(', ');
        colRows.push([
          hdr || `Column ${ci + 1}`,
          prof.kind,
          String(prof.filled),
          String(prof.blank),
          String(prof.unique),
          top || '-',
        ]);
        const nums = numericValues(colCells);
        if (nums.length) {
          const d = describeNumbers(nums);
          numRows.push([
            hdr || `Column ${ci + 1}`,
            d.min.toFixed(2),
            d.mean.toFixed(2),
            d.median.toFixed(2),
            d.stdev.toFixed(2),
            d.max.toFixed(2),
            `${d.outliers.length}`,
          ]);
        }
      });

      colTableSlot.replaceChildren(
        el('h3', { class: 'options__title' }, 'Column profiles'),
        table(['Column', 'Detected type', 'Filled', 'Missing', 'Unique', 'Top values'], colRows),
      );
      numTableSlot.replaceChildren(numRows.length
        ? el('div', { class: 'stack' },
          el('h3', { class: 'options__title' }, 'Numeric summaries & IQR outliers'),
          table(['Column', 'Min', 'Mean', 'Median', 'Std Dev', 'Max', 'Outliers'], numRows))
        : el('span'));
    }

    root.append(stack(
      input,
      el('div', { class: 'toolbar' },
        openTextButton((t) => { input.value = t; analyze(); }, { accept: '.csv,.tsv,.txt,text/*' }),
        button('Load example', () => { input.value = SAMPLE; analyze(); }),
        button('Clear', () => { input.value = ''; analyze(); })),
      statSlot,
      scanSlot,
      colTableSlot,
      numTableSlot,
    ));

    if (ctx.files?.[0]) ctx.files[0].text().then((t) => { input.value = t; analyze(); });
    else analyze();
  },
};
