// Shared screen parts for the CSV tools in this batch: the file and paste source, and a table preview.
import { el } from './dom.js';
import { detectDelimiter, parseCSV } from './csv.js';
import { button, field, fileDrop, stack, textarea, toast } from '../ui.js';

export const DELIMITER_OPTIONS = [
  ['auto', 'Detect automatically'],
  [',', 'Comma (,)'],
  [';', 'Semicolon (;)'],
  ['\t', 'Tab'],
  ['|', 'Pipe (|)'],
];

export const DELIMITER_NAMES = { ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'pipe' };

export const delimiterName = (delimiter) => DELIMITER_NAMES[delimiter] ?? `"${delimiter}"`;

/** Parses text with a chosen or detected delimiter. */
export function readTable(text, { delimiter = 'auto', header = true } = {}) {
  const resolved = delimiter === 'auto' ? detectDelimiter(text) : delimiter;
  const parsed = parseCSV(text, { delimiter: resolved, header });
  return { ...parsed, delimiter: resolved };
}

/** A drop zone and a paste field that hand back the raw text and the file name. */
export function csvSource({ onText, accept = '.csv,.tsv,.txt,text/*', label = 'Drop a CSV file here', hint = '.csv, .tsv or any delimited text file. It stays in this browser.', placeholder = 'name,city,age\nAna,Lisbon,34\nRavi,Pune,28' } = {}) {
  const paste = textarea({ mono: true, rows: 6, placeholder, 'aria-label': 'Paste CSV data' });
  const drop = fileDrop({
    accept,
    multiple: false,
    label,
    hint,
    buttonLabel: 'Choose a file',
    onFiles: ([file]) => file.text().then((text) => onText(text, file.name)),
  });
  const usePaste = button('Use the pasted text', () => {
    if (!paste.value.trim()) {
      toast('Paste some data first.', 'error');
      return;
    }
    onText(paste.value, 'pasted-data.csv');
  }, { variant: 'primary', icon: 'arrowRight' });
  const node = stack(drop.el, field('Or paste data', paste), el('div', { class: 'toolbar' }, usePaste));
  return {
    el: node,
    clear() { paste.value = ''; },
  };
}

const formatCount = (value) => new Intl.NumberFormat('en-US').format(value);

/** Table preview with row numbers and a note when rows are left out. */
export function renderPreview(headers, rows, { limit = 20 } = {}) {
  const shown = rows.slice(0, limit);
  const width = Math.max(headers.length, ...shown.map((row) => row.length), 0);
  const labels = Array.from({ length: width }, (_, index) => headers[index] || `Column ${index + 1}`);
  const table = el('div', { class: 'table-wrap' },
    el('table', { class: 'table' },
      el('thead', null, el('tr', null, el('th', { scope: 'col' }, '#'), ...labels.map((text) => el('th', { scope: 'col' }, text)))),
      el('tbody', null, shown.map((row, index) => el('tr', null,
        el('td', { class: 'muted' }, String(index + 1)),
        ...Array.from({ length: width }, (_, column) => el('td', null, row[column] ?? '')))))));
  const note = rows.length > limit
    ? `Showing the first ${formatCount(limit)} of ${formatCount(rows.length)} rows.`
    : `${formatCount(rows.length)} ${rows.length === 1 ? 'row' : 'rows'} shown.`;
  return stack(table, el('p', { class: 'muted' }, note));
}

/** Column names for a select control, numbered when a header cell is empty. */
export function columnChoices(headers, width) {
  const count = Math.max(headers.length, width ?? 0);
  return Array.from({ length: count }, (_, index) => [String(index), headers[index] || `Column ${index + 1}`]);
}

/** A checkbox list for choosing columns, with All and None buttons. */
export function columnPicker(labels, selected, { onChange, title = 'Columns' } = {}) {
  const list = el('div', { class: 'checks' });
  const draw = () => {
    list.replaceChildren(...labels.map((label, index) => {
      const box = el('input', {
        type: 'checkbox', checked: selected.has(index),
        onChange: (event) => {
          if (event.target.checked) selected.add(index);
          else selected.delete(index);
          onChange?.();
        },
      });
      return el('label', { class: 'check' }, box, el('span', null, label));
    }));
  };
  const selectAll = (on) => {
    selected.clear();
    if (on) labels.forEach((_, index) => selected.add(index));
    draw();
    onChange?.();
  };
  draw();
  const node = el('div', { class: 'stack' },
    el('div', { class: 'toolbar' },
      el('span', { class: 'field__label' }, title),
      button('All', () => selectAll(true), { size: 'sm' }),
      button('None', () => selectAll(false), { size: 'sm' })),
    list);
  return { el: node, redraw: draw };
}
