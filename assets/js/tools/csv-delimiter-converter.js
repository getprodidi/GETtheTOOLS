import { el } from '../lib/dom.js';
import { serializeDelimited } from '../lib/batch-12-csv.js';
import { DELIMITER_OPTIONS, delimiterName, readTable } from '../lib/batch-12-csvui.js';
import { checkbox, field, select, textTool } from '../ui.js';

const SAMPLE = `item\tsku\tqty\tunit_price
Notebook\tNB-01\t12\t4.50
"Pen, Blue"\tPN-02\t30\t1.25
Paper Ream\tPP-90\t5\t18.00`;

export default {
  mount(root, ctx) {
    let inDelim = 'auto';
    let outDelim = ',';
    let quoteAll = false;
    let lineEnding = '\r\n';

    const inSel = select(DELIMITER_OPTIONS, inDelim, (v) => { inDelim = v; tool.run(); });
    const outSel = select(DELIMITER_OPTIONS.filter(([v]) => v !== 'auto'), outDelim, (v) => { outDelim = v; tool.run(); });
    const leSel = select([['\r\n', 'CRLF (Excel / Windows)'], ['\n', 'LF (Unix / macOS)']], lineEnding, (v) => { lineEnding = v; tool.run(); });
    const quoteBox = checkbox('Quote every cell unconditionally', quoteAll, (v) => { quoteAll = v; tool.run(); });

    const tool = textTool({
      placeholder: 'Paste comma, semicolon, tab, or pipe separated text',
      outputLabel: 'Converted table',
      filename: () => `converted.${outDelim === '\t' ? 'tsv' : 'csv'}`,
      mime: 'text/csv;charset=utf-8',
      monoInput: true,
      openAccept: '.csv,.tsv,.txt,text/*',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Delimiters'),
        el('div', { class: 'grid-3' }, field('Input delimiter', inSel), field('Output delimiter', outSel), field('Line ending', leSel)),
        quoteBox),
      transform(raw) {
        if (!raw.trim()) return '';
        const parsed = readTable(raw, { delimiter: inDelim, header: false });
        tool.setOutputLabel(`Converted table (read as ${delimiterName(parsed.delimiter)})`);
        return serializeDelimited(parsed.rows, { delimiter: outDelim, quoteAll, lineEnding });
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE);
  },
};
