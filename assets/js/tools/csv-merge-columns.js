import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { fileStem, formatNumber } from '../lib/format.js';
import { columnPicker, csvSource, delimiterName, readTable, renderPreview } from '../lib/batch-12-csvui.js';
import { button, checkbox, field, notice, resultActions, select, stack, textInput } from '../ui.js';

const DELIMITERS = [['auto', 'Detect automatically'], [',', 'Comma (,)'], [';', 'Semicolon (;)'], ['\t', 'Tab'], ['|', 'Pipe (|)']];

export default {
  mount(root, ctx) {
    const state = {
      text: '', name: 'data.csv', headers: [], rows: [], width: 0, delimiter: ',',
      choice: 'auto', header: true, selected: new Set(), separator: ' ', skipEmpty: true,
      removeSources: true, headerName: 'merged',
    };
    let outputText = '';
    let outputRows = [];

    const pickerSlot = el('div');
    const status = el('div', { class: 'stack', 'aria-live': 'polite' });
    const previewSlot = el('div');
    const statsLine = el('p', { class: 'muted' });

    const source = csvSource({
      onText: (text, name) => load(text, name),
      label: 'Drop a CSV file here',
      hint: 'The columns are merged in this browser. Nothing is uploaded.',
      placeholder: 'first,last,city\nAda,Lovelace,London\nGrace,Hopper,New York',
    });

    const separator = textInput(' ', {
      placeholder: 'Space',
      onInput: (event) => { state.separator = event.target.value; render(); },
    });
    const headerName = textInput('merged', {
      onInput: (event) => { state.headerName = event.target.value; render(); },
    });
    const skipEmpty = checkbox('Skip empty cells', true, (on) => { state.skipEmpty = on; render(); });
    const removeSources = checkbox('Remove the merged columns', true, (on) => { state.removeSources = on; render(); });
    const delimiter = select(DELIMITERS, 'auto', (value) => {
      state.choice = value;
      if (state.text) reparse();
    });
    const headerToggle = checkbox('The first row holds the column names', true, (on) => {
      state.header = on;
      if (state.text) reparse();
    });

    const actions = resultActions({
      getText: () => outputText,
      filename: () => `${fileStem(state.name)}-merged.csv`,
      mime: 'text/csv;charset=utf-8',
    });

    const options = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Merge columns'),
      pickerSlot,
      el('div', { class: 'row' },
        field('Separator', separator, 'Type a space, a dash or any text. Type \\t for a tab.'),
        field('Name for the new column', headerName)),
      el('div', { class: 'checks' }, skipEmpty, removeSources));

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

    function expand(separatorText) {
      return separatorText.replace(/\\t/g, '\t').replace(/\\n/g, '\n');
    }

    function labelsFor() {
      return Array.from({ length: state.width }, (_, index) => state.headers[index] || `Column ${index + 1}`);
    }

    function buildPicker() {
      const picker = columnPicker(labelsFor(), state.selected, { onChange: render, title: 'Columns to merge' });
      pickerSlot.replaceChildren(picker.el);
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

    function reparse() {
      parse();
    }

    function parse() {
      const table = readTable(state.text, { delimiter: state.choice, header: state.header });
      state.headers = table.headers;
      state.rows = table.rows;
      state.delimiter = table.delimiter;
      state.width = state.rows.reduce((widest, row) => Math.max(widest, row.length), state.headers.length);
      if (!state.width) {
        state.selected = new Set();
        status.replaceChildren(notice('That file has no columns to merge.', 'error'));
        outputText = '';
        outputRows = [];
        pickerSlot.replaceChildren();
        previewSlot.replaceChildren();
        statsLine.textContent = '';
        actions.sync();
        return;
      }
      const defaults = state.width > 1 ? [0, 1] : [0];
      state.selected = new Set(defaults);
      buildPicker();
      render();
    }

    function render() {
      const picked = [...state.selected].sort((a, b) => a - b);
      if (!picked.length) {
        outputText = '';
        outputRows = [];
        statsLine.textContent = '';
        status.replaceChildren(notice('Select at least one column to merge.', 'error'));
        previewSlot.replaceChildren();
        actions.sync();
        return;
      }
      status.replaceChildren();
      const joined = expand(state.separator);
      const merged = state.rows.map((row) => {
        const parts = picked.map((column) => String(row[column] ?? '').trim());
        return (state.skipEmpty ? parts.filter((part) => part !== '') : parts).join(joined);
      });
      const mergedHeader = state.headerName.trim() || 'merged';
      const buildRow = (row, mergedValue) => {
        const cells = [];
        const width = Math.max(row.length, state.width);
        for (let index = 0; index < width; index += 1) {
          if (state.removeSources && index === picked[0]) cells.push(mergedValue);
          if (!state.removeSources || !state.selected.has(index)) cells.push(row[index] ?? '');
        }
        if (!state.removeSources) cells.push(mergedValue);
        return cells;
      };

      outputRows = state.rows.map((row, index) => buildRow(row, merged[index]));
      const hasHeader = state.headers.length > 0;
      const outputHeaders = hasHeader ? buildRow(state.headers, mergedHeader) : [];
      outputText = toCSV(hasHeader ? [outputHeaders, ...outputRows] : outputRows, { delimiter: state.delimiter });
      const outWidth = outputRows.length ? outputRows[0].length : (hasHeader ? outputHeaders.length : 0);
      statsLine.textContent = `${formatNumber(state.rows.length, 0)} rows, ${state.width} columns in, ${outWidth} columns out, ${delimiterName(state.delimiter)} separated.`;
      previewSlot.replaceChildren(renderPreview(hasHeader ? outputHeaders : [], outputRows, { limit: 20 }));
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
