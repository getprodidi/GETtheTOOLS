// Reading and writing delimited text. Pure functions, usable in the browser and in Node.

const CANDIDATES = [',', ';', '\t', '|'];

/** Counts unquoted delimiters outside a quoted field. */
function countDelimiter(text, delimiter) {
  let count = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') i += 1;
      else quoted = !quoted;
    } else if (char === delimiter && !quoted) count += 1;
  }
  return count;
}

/** Picks the delimiter that appears most often in the first line. Defaults to a comma. */
export function detectDelimiter(text) {
  const firstLine = String(text).slice(0, 4000).split(/\r?\n/)[0] || '';
  let best = ',';
  let bestCount = 0;
  for (const candidate of CANDIDATES) {
    const count = countDelimiter(firstLine, candidate);
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Parses delimited text. With header on (the default), the first row becomes `headers`.
 * Handles quoted fields, doubled quotes, CRLF line endings and a byte-order mark.
 */
export function parseCSV(text, { delimiter = detectDelimiter(text), header = true } = {}) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;

  while (i < text.length) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += char;
    } else if (char === '"' && field === '') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += char;
    i += 1;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  while (rows.length && rows[rows.length - 1].every((cell) => cell === '')) rows.pop();

  const headers = header ? (rows.shift() ?? []) : [];
  return { headers, rows, delimiter };
}

const needsQuotes = (value, delimiter) => /["\r\n]|^\s|\s$/.test(value) || value.includes(delimiter);

/** Serializes rows as delimited text. Fields that need it are quoted. */
export function toCSV(rows, { delimiter = ',', headers } = {}) {
  const all = headers?.length ? [headers, ...rows] : rows;
  const line = (row) => row.map((cell) => {
    const value = String(cell ?? '');
    return needsQuotes(value, delimiter) ? `"${value.replace(/"/g, '""')}"` : value;
  }).join(delimiter);
  return all.map(line).join('\r\n');
}

export const toTSV = (rows, { headers } = {}) => toCSV(rows, { delimiter: '\t', headers });

export function toJSON(rows, { headers = [], arrays = false, indent = 2 } = {}) {
  const value = arrays
    ? rows
    : rows.map((row) => Object.fromEntries(headers.map((header, index) => [header || `column${index + 1}`, index < row.length ? row[index] : ''])));
  return JSON.stringify(value, null, indent);
}

export function toMarkdown(rows, { headers = [] } = {}) {
  const all = headers.length ? [headers, ...rows] : rows;
  if (!all.length) return '';
  const cell = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const width = Math.max(...all.map((r) => r.length));
  const pad = (row) => Array.from({ length: width }, (_, i) => cell(row[i]));
  const line = (row) => `| ${pad(row).join(' | ')} |`;
  return [line(all[0]), `| ${Array(width).fill('---').join(' | ')} |`, ...all.slice(1).map(line)].join('\n');
}

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

export function toHTML(rows, { headers = [] } = {}) {
  const tag = (name, row) => `    <tr>${row.map((cell) => `      <${name}>${escapeHtml(cell)}</${name}>`).join('\n')}</tr>`;
  return [
    '<table>',
    ...(headers.length ? ['  <thead>', tag('th', headers), '  </thead>'] : []),
    ...(rows.length ? ['  <tbody>', ...rows.map((row) => tag('td', row)), '  </tbody>'] : []),
    '</table>',
  ].join('\n');
}

export function transpose(rows) {
  const width = Math.max(0, ...rows.map((row) => row.length));
  return Array.from({ length: width }, (_, column) => rows.map((row) => row[column] ?? ''));
}

const cell = (value) => {
  if (value === undefined || value === null) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

/**
 * JSON as a table. An array of objects uses the union of its keys as columns; a single object makes
 * one row. With an array of arrays, the first row can serve as the header row.
 */
export function jsonToTable(data, { headerRow = true } = {}) {
  const items = Array.isArray(data) ? data : [data];
  if (!items.length) return { headers: [], rows: [] };

  if (Array.isArray(items[0])) {
    const width = Math.max(...items.map((row) => row.length));
    const rows = items.map((row) => Array.from({ length: width }, (_, index) => cell(row[index])));
    if (!headerRow) return { headers: [], rows };
    const headers = rows.shift().map((header, index) => header || `column${index + 1}`);
    return { headers, rows };
  }
  if (items.some((item) => !item || typeof item !== 'object')) {
    return { headers: ['value'], rows: items.map((item) => [cell(item)]) };
  }
  const headers = [...new Set(items.flatMap((item) => Object.keys(item)))];
  return { headers, rows: items.map((item) => headers.map((key) => cell(item[key]))) };
}
