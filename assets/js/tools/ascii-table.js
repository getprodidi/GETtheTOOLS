import { toCSV } from '../lib/csv.js';
import { el } from '../lib/dom.js';
import { button, copyWithToast, downloadText, field, notice, stack, textInput } from '../ui.js';

const CONTROLS = [
  ['NUL', 'Null'], ['SOH', 'Start of heading'], ['STX', 'Start of text'], ['ETX', 'End of text'],
  ['EOT', 'End of transmission'], ['ENQ', 'Enquiry'], ['ACK', 'Acknowledge'], ['BEL', 'Bell'],
  ['BS', 'Backspace'], ['HT', 'Horizontal tab'], ['LF', 'Line feed'], ['VT', 'Vertical tab'],
  ['FF', 'Form feed'], ['CR', 'Carriage return'], ['SO', 'Shift out'], ['SI', 'Shift in'],
  ['DLE', 'Data link escape'], ['DC1', 'Device control 1'], ['DC2', 'Device control 2'], ['DC3', 'Device control 3'],
  ['DC4', 'Device control 4'], ['NAK', 'Negative acknowledge'], ['SYN', 'Synchronous idle'], ['ETB', 'End of transmission block'],
  ['CAN', 'Cancel'], ['EM', 'End of medium'], ['SUB', 'Substitute'], ['ESC', 'Escape'],
  ['FS', 'File separator'], ['GS', 'Group separator'], ['RS', 'Record separator'], ['US', 'Unit separator'],
];

const PRINTABLE_NAMES = {
  32: 'Space', 33: 'Exclamation mark', 34: 'Quotation mark', 35: 'Number sign', 36: 'Dollar sign',
  37: 'Percent sign', 38: 'Ampersand', 39: 'Apostrophe', 40: 'Left parenthesis', 41: 'Right parenthesis',
  42: 'Asterisk', 43: 'Plus sign', 44: 'Comma', 45: 'Hyphen', 46: 'Full stop', 47: 'Slash',
  58: 'Colon', 59: 'Semicolon', 60: 'Less than', 61: 'Equals', 62: 'Greater than', 63: 'Question mark',
  64: 'At sign', 91: 'Left bracket', 92: 'Backslash', 93: 'Right bracket', 94: 'Caret', 95: 'Underscore',
  96: 'Grave accent', 123: 'Left brace', 124: 'Vertical bar', 125: 'Right brace', 126: 'Tilde',
};

const ESCAPES = { '\\0': 0, '\\t': 9, '\\n': 10, '\\r': 13, '\\e': 27, '\\\\': 92 };

const ROWS = Array.from({ length: 128 }, (_, code) => {
  const control = code < 32 ? CONTROLS[code] : code === 127 ? ['DEL', 'Delete'] : null;
  const name = control
    ? control[1]
    : PRINTABLE_NAMES[code] ?? (code >= 48 && code <= 57 ? `Digit ${String.fromCharCode(code)}`
      : code >= 65 && code <= 90 ? `Uppercase ${String.fromCharCode(code)}`
        : code >= 97 && code <= 122 ? `Lowercase ${String.fromCharCode(code)}` : '');
  return {
    code,
    dec: String(code),
    hex: code.toString(16).toUpperCase().padStart(2, '0'),
    oct: code.toString(8).padStart(3, '0'),
    bin: code.toString(2).padStart(8, '0'),
    char: code >= 32 && code < 127 ? String.fromCharCode(code) : '',
    escape: control ? (code === 0 ? '\\0' : `\\x${code.toString(16).toUpperCase().padStart(2, '0')}`) : '',
    name,
    control: Boolean(control),
  };
});

const mono = (text, muted = false) => el('span', {
  style: { fontFamily: 'var(--font-mono)', color: muted ? 'var(--muted)' : undefined },
}, text);

function matches(row, query) {
  if (!query) return true;
  if (query in ESCAPES) return row.code === ESCAPES[query];
  if (/^0x[0-9a-f]+$/i.test(query)) return row.code === Number.parseInt(query.slice(2), 16);
  if (/^0o[0-7]+$/i.test(query)) return row.code === Number.parseInt(query.slice(2), 8);
  if (/^0b[01]+$/i.test(query)) return row.code === Number.parseInt(query.slice(2), 2);
  if (/^\d+$/.test(query)) return row.code === Number(query);
  if (query.length === 1) return row.char === query;
  const needle = query.toLowerCase();
  return row.name.toLowerCase().includes(needle);
}

export default {
  mount(root) {
    const filter = textInput('', {
      placeholder: 'A character, a name or a code such as 65, 0x41 or \\n',
      onInput: () => render(),
    });
    filter.setAttribute('aria-label', 'Find a character');

    const summary = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const tableHost = el('div');
    const empty = el('p', { class: 'empty', hidden: true }, 'No character matches that. Try one character, a control name such as ESC, or a code in decimal, 0x hex, 0o octal or 0b binary.');
    let visible = ROWS;

    const renderRow = (row) => {
      const cells = [
        el('td', { class: 'num' }, row.dec),
        el('td', { class: 'num' }, mono(row.hex)),
        el('td', { class: 'num' }, mono(row.oct)),
        el('td', { class: 'num' }, mono(row.bin)),
        el('td', null, row.char ? mono(row.char) : mono(row.escape, true)),
        el('td', null, row.name),
        el('td', null, button('Copy', (event) => {
          event.stopPropagation();
          copyRow(row);
        }, { size: 'sm', variant: 'ghost', 'aria-label': `Copy ${row.char || row.escape}, code ${row.code}` })),
      ];
      return el('tr', {
        style: { cursor: 'pointer' },
        onClick: () => copyRow(row),
      }, cells);
    };

    const copyRow = (row) => {
      if (row.char) copyWithToast(row.char);
      else copyWithToast(row.escape);
    };

    const render = () => {
      const query = filter.value.trim();
      visible = ROWS.filter((row) => matches(row, query));
      tableHost.replaceChildren(el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', null, el('tr', null,
          ['Decimal', 'Hex', 'Octal', 'Binary', 'Char', 'Name', ''].map((label, index) => (
            el('th', { scope: 'col', class: index > 0 && index < 4 ? 'num' : undefined }, label)
          )))),
        el('tbody', null, visible.map(renderRow)))));
      empty.hidden = visible.length > 0;
      const controls = ROWS.filter((row) => row.control).length;
      summary.textContent = query
        ? `${visible.length} of 128 characters match "${query}".`
        : `128 characters, ${controls} of them control codes. Click a row to copy the character.`;
    };

    const tableCsv = () => toCSV(visible.map((row) => [row.dec, row.hex, row.oct, row.bin, row.char || row.escape, row.name]), {
      headers: ['Decimal', 'Hex', 'Octal', 'Binary', 'Char', 'Name'],
    });

    root.append(stack(
      el('div', { class: 'toolbar' },
        field('Find', filter),
        el('span', { class: 'toolbar__spacer' }),
        button('Copy as CSV', () => copyWithToast(tableCsv()), { icon: 'copy' }),
        button('Download CSV', () => downloadText(tableCsv(), 'ascii-table.csv', 'text/csv;charset=utf-8'), { icon: 'download' }),
        button('Show all', () => { filter.value = ''; render(); filter.focus(); })),
      summary,
      tableHost,
      empty,
      notice('ASCII covers codes 0 to 127. Bytes from 128 to 255 belong to other encodings, so they are not listed here.', 'info'),
    ));

    render();
  },
};
