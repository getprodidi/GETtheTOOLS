import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { fileStem, formatNumber } from '../lib/format.js';
import { csvSource, delimiterName, readTable, renderPreview } from '../lib/batch-12-csvui.js';
import { button, checkbox, field, notice, resultActions, select, stack, textInput } from '../ui.js';

const DELIMITERS = [['auto', 'Detect automatically'], [',', 'Comma (,)'], [';', 'Semicolon (;)'], ['\t', 'Tab'], ['|', 'Pipe (|)']];
const MAX_COLUMNS = 40;

export default {
  mount(root, ctx) {
    const state = {
      text: '', name: 'data.csv', headers: [], rows: [], width: 0, delimiter: ',', choice: 'auto', header: true,
      column: 0, separator: ',', regex: false, keepOriginal: false, trim: true,
    };
    let outputText = '';
    let outputRows = [];

    const columnSlot = el('div');
    const status = el('div', { class: 'stack', 'aria-live': 'polite' });
    const previewSlot = el('div');
    const statsLine = el('p', { class: 'muted' });

    const source = csvSource({
      onText: (text, name) => load(text, name),
      label: 'Drop a CSV file here',
      hint: 'One column is split into several. The file stays in this browser.',
      placeholder: 'name,tags\nAda,"math,computing"\nGrace,"cobol,compilers"',
    });

    const separator = textInput(',', {
      placeholder: 'For example , or ; or \\t',
      onInput: (event) => { state.separator = event.target.value; render(); },
    });
    const regexToggle = checkbox('Treat the separator as a regular expression', false, (on) => { state.regex = on; render(); });
    const keepToggle = checkbox('Keep the original column', false, (on) => { state.keepOriginal = on; render(); });
    const trimToggle = checkbox('Trim spaces from each part', true, (on) => { state.trim = on; render(); });
    const delimiter = select(DELIMITERS, 'auto', (value) => {
      state.choice = value;
      if (state.text) parse();
    });
    const headerToggle = checkbox('The first row holds the column names', true, (on) => {
      state.header = on;
      if (state.text) parse();
    });

    const actions = resultActions({
      getText: () => outputText,
      filename: () => `${fileStem(state.name)}-split.csv`,
      mime: 'text/csv;charset=utf-8',
    });

    const options = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Split a column'),
      columnSlot,
      el('div', { class: 'row' },
        field('Separator', separator, 'Type \\t for a tab. With the regular expression option, this is a JavaScript pattern.')),
      el('p', { class: 'field__hint' }, `A row that splits into more than ${MAX_COLUMNS} parts stops with an error.`),
      el('div', { class: 'checks' }, regexToggle, keepToggle, trimToggle));

    const work = stack(
      el('div', { class: 'toolbar' },
        button('Open a different file', reopen, { size: 'sm', icon: 'folder' }),
        field('Delimiter', delimiter),
        headerToggle),
      options,
      statsLine,
      status,
      previewSlot,
      el('div', { class: 'toolbar' }, actions.el),
    );
    work.hidden = true;
    root.append(source.el, work);

    const expand = (value) => value.replace(/\\t/g, '\t').replace(/\\n/g, '\n');

    function labels() {
      return Array.from({ length: state.width }, (_, index) => state.headers[index] || `Column ${index + 1}`);
    }

    function buildColumnSelect() {
      const control = select(labels().map((label, index) => [String(index), label]), String(state.column), (value) => {
        state.column = Number(value);
        render();
      });
      columnSlot.replaceChildren(field('Column to split', control));
    }

    function load(text, name) {
      state.text = text;
      state.name = name || 'data.csv';
      state.choice = 'auto';
      delimiter.value = 'auto';
      state.header = true;
      headerToggle.checked = true;
      parse();
      source.el.hidden = true;
      work.hidden = false;
    }

    function parse() {
      const table = readTable(state.text, { delimiter: state.choice, header: state.header });
      state.headers = table.headers;
      state.rows = table.rows;
      state.delimiter = table.delimiter;
      state.width = state.rows.reduce((widest, row) => Math.max(widest, row.length), state.headers.length);
      state.column = 0;
      buildColumnSelect();
      render();
    }

    function clear(message, type = 'error') {
      outputText = '';
      outputRows = [];
      statsLine.textContent = '';
      status.replaceChildren(message ? notice(message, type) : '');
      previewSlot.replaceChildren();
      actions.sync();
    }

    function render() {
      if (!state.width) {
        clear('That file has no columns to split.');
        return;
      }
      if (!expand(state.separator)) {
        clear('Enter a separator to split on.');
        return;
      }
      let pattern;
      try {
        pattern = state.regex ? new RegExp(expand(state.separator)) : null;
      } catch (error) {
        clear(`The regular expression is not valid: ${error.message}`);
        return;
      }
      const column = Math.min(state.column, state.width - 1);
      const splitRow = (row) => {
        const value = String(row[column] ?? '');
        let parts;
        if (pattern) parts = value.split(pattern);
        else parts = value.split(expand(state.separator));
        if (state.trim) parts = parts.map((part) => part.trim());
        return parts;
      };
      const splitRows = state.rows.map(splitRow);
      const parts = splitRows.reduce((widest, row) => Math.max(widest, row.length), 1);
      if (parts > MAX_COLUMNS) {
        clear(`One row splits into ${parts} parts. That is more than the ${MAX_COLUMNS} columns this tool allows. Choose a different separator.`);
        return;
      }
      status.replaceChildren();
      const base = state.headers[column] || `Column ${column + 1}`;
      const newNames = Array.from({ length: parts }, (_, index) => `${base} ${index + 1}`);

      const buildRow = (row, splitParts) => {
        const cells = [];
        state.headers.forEach((_, index) => {
          if (index !== column) {
            cells.push(row[index] ?? '');
            return;
          }
          if (state.keepOriginal) cells.push(row[index] ?? '');
          for (let part = 0; part < parts; part += 1) cells.push(splitParts[part] ?? '');
        });
        // Rows can be wider than the header row; those extra cells stay as they are.
        for (let index = state.headers.length; index < row.length; index += 1) {
          if (index !== column) cells.push(row[index] ?? '');
        }
        return cells;
      };

      const hasHeader = state.headers.length > 0;
      const outputHeaders = hasHeader ? buildRow(state.headers, newNames) : [];
      outputRows = state.rows.map((row, index) => buildRow(row, splitRows[index]));
      outputText = toCSV(hasHeader ? [outputHeaders, ...outputRows] : outputRows, { delimiter: state.delimiter });
      const outWidth = outputRows.length ? Math.max(...outputRows.map((row) => row.length)) : outputHeaders.length;
      statsLine.textContent = `${formatNumber(state.rows.length, 0)} rows. "${base}" becomes ${parts} ${parts === 1 ? 'column' : 'columns'}. ${state.width} columns in, ${outWidth} out, ${delimiterName(state.delimiter)} separated.`;
      previewSlot.replaceChildren(renderPreview(outputHeaders, outputRows, { limit: 20 }));
      actions.sync();
    }

    function reopen() {
      work.hidden = true;
      source.el.hidden = false;
      source.clear();
    }

    if (ctx.files.length) ctx.files[0].text().then((text) => load(text, ctx.files[0].name));
    else if (ctx.text) load(ctx.text, 'pasted-data.csv');
  },
};
