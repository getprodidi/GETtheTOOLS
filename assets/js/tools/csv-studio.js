import { el, qs } from '../lib/dom.js';
import { detectDelimiter, parseCSV, toCSV, toHTML, toJSON, toMarkdown, toTSV, transpose } from '../lib/csv.js';
import { fileStem } from '../lib/format.js';
import { button, checkbox, copyText, downloadText, field, fileDrop, segmented, select, stack, textarea, toast } from '../ui.js';

const PAGE_SIZE = 100;
const DELIMITERS = [[',', 'Comma (,)'], [';', 'Semicolon (;)'], ['\t', 'Tab'], ['|', 'Pipe (|)']];
const FORMATS = [['csv', 'CSV'], ['tsv', 'TSV'], ['json', 'JSON'], ['markdown', 'Markdown'], ['html', 'HTML table']];
const EXTENSIONS = { csv: 'csv', tsv: 'tsv', json: 'json', markdown: 'md', html: 'html' };
const MIME = {
  csv: 'text/csv;charset=utf-8',
  tsv: 'text/tab-separated-values;charset=utf-8',
  json: 'application/json',
  markdown: 'text/markdown;charset=utf-8',
  html: 'text/html;charset=utf-8',
};

const count = (value) => new Intl.NumberFormat('en-US').format(value);

function compareCells(a, b) {
  const one = Number(a);
  const two = Number(b);
  // Numbers sort as numbers when both cells hold one.
  if (a.trim() !== '' && b.trim() !== '' && Number.isFinite(one) && Number.isFinite(two)) return one - two;
  return String(a).localeCompare(String(b));
}

export default {
  mount(root, ctx) {
    const state = { headers: [], rows: [], delimiter: ',', filter: '', sort: null, page: 0, format: 'csv' };
    let sourceName = 'data.csv';

    const drop = fileDrop({
      accept: '.csv,.tsv,.txt,text/*', multiple: false, label: 'Drop a CSV file here',
      hint: '.csv, .tsv or any delimited text file. It stays in this browser.',
      buttonLabel: 'Choose a file', onFiles: ([file]) => file.text().then((text) => open(text, file.name)),
    });
    const landing = stack(
      drop.el,
      field('Or paste your data', textarea({
        mono: true, rows: 5,
        placeholder: 'name,city,age\nAna,Lisbon,34\nRavi,Pune,28',
      })),
      el('div', { class: 'toolbar' }, button('Open pasted text', () => {
        const text = qs('textarea', landing).value;
        if (text.trim()) open(text, 'pasted-data.csv');
        else toast('Paste some data first.', 'error');
      }, { variant: 'primary', icon: 'arrowRight' })),
    );

    // ---------- Editor ----------

    const gridWrap = el('div', { class: 'grid-wrap' });
    const pager = el('div', { class: 'pager' });
    const statsLine = el('p', { class: 'muted' });
    const delimiterSelect = select(DELIMITERS, ',', (value) => { state.delimiter = value; paint(); });
    const headerToggle = checkbox('First row is a header', true, toggleHeader);
    const filterInput = el('input', {
      class: 'input input--filter', type: 'search', placeholder: 'Filter rows…', 'aria-label': 'Filter rows',
      onInput: (event) => {
        state.filter = event.target.value;
        state.page = 0;
        paint();
      },
    });
    const formatSwitch = segmented('csv-format', FORMATS, state.format, (value) => {
      state.format = value;
      syncExportName();
    }, { label: 'Export as' });
    const fileName = el('input', { class: 'input', value: 'data.csv', spellcheck: false, 'aria-label': 'File name' });

    const columnCount = () => state.rows.reduce((width, row) => Math.max(width, row.length), state.headers.length);

    // Every data row with its real index, narrowed by the filter and put in the chosen order.
    const visible = () => {
      const needle = state.filter.trim().toLowerCase();
      let rows = state.rows.map((row, real) => ({ row, real }));
      if (needle) rows = rows.filter(({ row }) => row.some((cell) => cell.toLowerCase().includes(needle)));
      if (state.sort) {
        const { col, dir } = state.sort;
        rows = rows.sort((a, b) => compareCells(a.row[col] ?? '', b.row[col] ?? '') * dir || a.real - b.real);
      }
      return rows;
    };

    function buildTable(slice, columns) {
      const head = el('tr', null, el('th', { scope: 'col' }, '#'));
      for (let col = 0; col < columns; col += 1) {
        const sorted = state.sort?.col === col ? state.sort.dir : 0;
        head.append(el('th', {
          scope: 'col', title: 'Sort by this column',
          class: sorted ? 'is-sorted' : null,
          onClick: () => {
            state.sort = sorted === 1 ? { col, dir: -1 } : (sorted === -1 ? null : { col, dir: 1 });
            paint();
          },
        },
        state.headers[col] || `Column ${col + 1}`,
        sorted ? (sorted === 1 ? ' ▲' : ' ▼') : '',
        el('button', {
          class: 'th-remove', type: 'button', title: `Remove column ${col + 1}`, 'aria-label': `Remove column ${col + 1}`,
          onClick: (event) => {
            event.stopPropagation();
            removeColumn(col);
          },
        }, '×')));
      }
      const body = el('tbody', null, slice.map(({ row, real }) => el('tr', null,
        el('td', null, String(real + 1)),
        ...Array.from({ length: columns }, (_, col) => el('td', {
          contenteditable: 'true', spellcheck: false,
          onBlur: (event) => {
            if (state.rows[real]) state.rows[real][col] = event.target.textContent ?? '';
          },
        }, row[col] ?? '')))));
      return el('table', { class: 'grid-table' }, el('thead', null, head), body);
    }

    function paint() {
      const rows = visible();
      const columns = columnCount();
      const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
      state.page = Math.min(state.page, pages - 1);
      const start = state.page * PAGE_SIZE;
      const shown = rows.slice(start, start + PAGE_SIZE);

      statsLine.textContent = `${count(state.rows.length)} rows × ${columns} columns`
        + (state.filter.trim() ? ` · ${count(rows.length)} match the filter` : '')
        + (state.delimiter === '\t' ? ' · tab separated' : ` · separated by "${state.delimiter}"`);
      gridWrap.replaceChildren(buildTable(shown, columns));

      const navigation = [el('span', { class: 'muted' }, `Rows ${count(start + 1)}–${count(Math.min(start + PAGE_SIZE, rows.length))} of ${count(rows.length)}`)];
      if (pages > 1) {
        navigation.push(
          button('Previous', () => { state.page -= 1; paint(); }, { size: 'sm', disabled: state.page === 0 }),
          el('span', { class: 'pager__page' }, `Page ${state.page + 1} of ${count(pages)}`),
          button('Next', () => { state.page += 1; paint(); }, { size: 'sm', disabled: state.page >= pages - 1 }),
        );
      }
      pager.replaceChildren(...navigation);
    }

    function toggleHeader(on) {
      if (!on && state.headers.length) {
        state.rows.unshift(state.headers);
        state.headers = [];
      } else if (on && state.rows.length) {
        state.headers = state.rows.shift();
      }
      paint();
    }

    function removeColumn(col) {
      state.headers.splice(col, 1);
      state.rows.forEach((row) => row.splice(col, 1));
      state.sort = null;
      paint();
    }

    const transform = (change, message) => {
      const before = state.rows.length;
      change();
      state.sort = null;
      state.page = 0;
      paint();
      if (message) toast(message(before));
    };

    // Enter finishes an edit instead of adding a line inside the cell.
    gridWrap.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target.closest('td[contenteditable]')) {
        event.preventDefault();
        event.target.blur();
      }
    });

    const exportText = () => {
      switch (state.format) {
        case 'tsv': return toTSV(state.headers.length ? [state.headers, ...state.rows] : state.rows);
        case 'json': return toJSON(state.rows, { headers: state.headers, arrays: !state.headers.length });
        case 'markdown': return toMarkdown(state.rows, { headers: state.headers });
        case 'html': return toHTML(state.rows, { headers: state.headers });
        default: return toCSV(state.headers.length ? [state.headers, ...state.rows] : state.rows, { delimiter: state.delimiter });
      }
    };
    const syncExportName = () => {
      fileName.value = `${fileStem(sourceName)}.${EXTENSIONS[state.format]}`;
    };

    const editor = stack(
      el('div', { class: 'toolbar' },
        button('Open a different file', reset, { size: 'sm', icon: 'folder' }),
        field('Delimiter', delimiterSelect), headerToggle, filterInput),
      el('div', { class: 'toolbar' },
        button('Transpose', () => transform(() => {
          const matrix = transpose(state.headers.length ? [state.headers, ...state.rows] : state.rows);
          state.headers = state.headers.length ? (matrix.shift() ?? []) : [];
          state.rows = matrix;
        }), { size: 'sm', icon: 'swap' }),
        button('Remove duplicate rows', () => transform(() => {
          const seen = new Set();
          state.rows = state.rows.filter((row) => {
            const key = JSON.stringify(row);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
        }, (before) => `${before - state.rows.length} duplicate rows removed.`), { size: 'sm' }),
        button('Trim spaces in cells', () => transform(() => {
          state.rows.forEach((row) => row.forEach((cell, index) => { row[index] = cell.trim(); }));
          state.headers = state.headers.map((header) => header.trim());
        }, () => 'Spaces removed from the edges of every cell.'), { size: 'sm' })),
      statsLine,
      gridWrap,
      pager,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Export'),
        formatSwitch,
        el('p', { class: 'field__hint' }, 'Every row is exported, including those hidden by the filter. With a header row, JSON becomes a list of objects; without one, a list of lists.'),
        el('div', { class: 'row' },
          el('label', { class: 'field' }, el('span', { class: 'field__label' }, 'File name'), fileName),
          button('Copy', async () => {
            const ok = await copyText(exportText());
            toast(ok ? 'Copied to clipboard' : 'Could not copy. Select the text and copy it manually.', ok ? 'ok' : 'error');
          }, { icon: 'copy' }),
          button('Download', () => downloadText(exportText(), fileName.value, MIME[state.format]), { variant: 'primary', icon: 'download' }))),
    );
    editor.hidden = true;

    function open(text, name) {
      const delimiter = detectDelimiter(text);
      const parsed = parseCSV(text, { delimiter });
      if (!parsed.headers.length && !parsed.rows.length) {
        toast('That file is empty.', 'error');
        return;
      }
      Object.assign(state, { headers: parsed.headers, rows: parsed.rows, delimiter, filter: '', sort: null, page: 0, format: 'csv' });
      sourceName = name;
      delimiterSelect.value = delimiter;
      qs('input', headerToggle).checked = true;
      filterInput.value = '';
      landing.hidden = true;
      editor.hidden = false;
      syncExportName();
      paint();
    }

    function reset() {
      editor.hidden = true;
      landing.hidden = false;
      qs('textarea', landing).value = '';
    }

    root.append(landing, editor);
    if (ctx.files.length) ctx.files[0].text().then((text) => open(text, ctx.files[0].name));
    else if (ctx.text) open(ctx.text, 'pasted-data.csv');
  },
};
