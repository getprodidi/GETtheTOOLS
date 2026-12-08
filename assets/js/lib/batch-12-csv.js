// Shared calculations for the CSV tools added in this batch.
// Pure functions only, so the tests and Node can import this file without a DOM.

const NUMBER = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[-+]\d{2}:?\d{2})?$/;

/** A trimmed cell that holds a plain number, or null. Currency signs and thousands separators make it text. */
export function toNumber(value) {
  const text = String(value ?? '').trim();
  if (!text || !NUMBER.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

/** The quantile of a sorted list, with linear interpolation between the two nearest values. */
export function quantile(sorted, p) {
  if (!sorted.length) return null;
  if (sorted.length === 1) return sorted[0];
  const position = (sorted.length - 1) * p;
  const base = Math.floor(position);
  const rest = position - base;
  const next = sorted[base + 1];
  return next === undefined ? sorted[base] : sorted[base] + rest * (next - sorted[base]);
}

/** Count, sum, centre and spread of a list of numbers, plus the values outside 1.5 times the interquartile range. */
export function describeNumbers(numbers) {
  if (!numbers.length) {
    return { count: 0, sum: null, min: null, max: null, mean: null, median: null, stdev: null, q1: null, q3: null, iqr: null, lowFence: null, highFence: null, outliers: [] };
  }
  const sorted = [...numbers].sort((a, b) => a - b);
  const count = sorted.length;
  const sum = sorted.reduce((total, value) => total + value, 0);
  const mean = sum / count;
  const median = quantile(sorted, 0.5);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const variance = count > 1 ? sorted.reduce((total, value) => total + (value - mean) ** 2, 0) / (count - 1) : 0;
  const lowFence = q1 - 1.5 * iqr;
  const highFence = q3 + 1.5 * iqr;
  return {
    count,
    sum,
    min: sorted[0],
    max: sorted[count - 1],
    mean,
    median,
    stdev: Math.sqrt(variance),
    q1,
    q3,
    iqr,
    lowFence,
    highFence,
    outliers: sorted.filter((value) => value < lowFence || value > highFence),
  };
}

/** How a column reads: empty, number, date, true/false or text. Dates are only recognised in ISO form. */
export function profileColumn(cells) {
  let filled = 0;
  let blank = 0;
  let numbers = 0;
  let dates = 0;
  let booleans = 0;
  const seen = new Set();
  for (const raw of cells) {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) {
      blank += 1;
      continue;
    }
    filled += 1;
    seen.add(trimmed);
    if (toNumber(trimmed) !== null) numbers += 1;
    if (ISO_DATE.test(trimmed) || ISO_DATE_TIME.test(trimmed)) dates += 1;
    if (trimmed === 'true' || trimmed === 'false' || trimmed === 'TRUE' || trimmed === 'FALSE') booleans += 1;
  }
  let kind = 'text';
  if (!filled) kind = 'empty';
  else if (numbers === filled) kind = 'number';
  else if (dates === filled) kind = 'date';
  else if (booleans === filled) kind = 'boolean';
  return { filled, blank, unique: seen.size, numbers, kind };
}

/** Every cell of a column that reads as a number, in row order. */
export function numericValues(cells) {
  const values = [];
  for (const cell of cells) {
    const number = toNumber(cell);
    if (number !== null) values.push(number);
  }
  return values;
}

/** The most common values of a column, with their share of the filled cells. */
export function topValues(cells, limit = 8) {
  const counts = new Map();
  let total = 0;
  for (const raw of cells) {
    const value = String(raw ?? '').trim();
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
    total += 1;
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count, share: total ? count / total : 0 }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    .slice(0, limit);
}

/**
 * Groups row indices by the values of the chosen columns. Empty `columns` means every column.
 * duplicateRows counts the extra copies, so two equal rows make one duplicate.
 */
export function groupRows(rows, { columns, ignoreCase = false, trim = true } = {}) {
  const width = rows.reduce((widest, row) => Math.max(widest, row.length), 0);
  const use = columns?.length ? [...columns].sort((a, b) => a - b) : Array.from({ length: width }, (_, index) => index);
  const keyOf = (row) => use.map((column) => {
    let value = String(row[column] ?? '');
    if (trim) value = value.trim();
    if (ignoreCase) value = value.toLowerCase();
    return value;
  }).join('\u0000');
  const groups = new Map();
  rows.forEach((row, index) => {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.rows.push(index);
    else groups.set(key, { key, rows: [index], values: use.map((column) => row[column] ?? '') });
  });
  const list = [...groups.values()];
  const duplicates = list.filter((group) => group.rows.length > 1);
  return {
    groups: list,
    duplicates,
    duplicateRows: duplicates.reduce((total, group) => total + group.rows.length - 1, 0),
    uniqueRows: list.length,
    columns: use,
  };
}

const isWhitespace = (char) => char === ' ' || char === '\t';

/**
 * Walks the raw text and reports record widths, quote problems and line endings, with line numbers.
 * The cell counts follow the same rules as parseCSV in csv.js.
 */
export function scanCsv(text, delimiter = ',') {
  const input = String(text);
  const problems = [];
  const records = [];
  const lineEndings = { crlf: 0, lf: 0, cr: 0 };
  const bom = input.charCodeAt(0) === 0xfeff;
  let i = bom ? 1 : 0;
  let line = 1;
  let column = 1;
  let cells = 1;
  let rowLine = 1;
  let recordHasContent = false;
  let quoted = false;
  let quoteLine = 1;
  let fieldHasContent = false;
  let afterQuote = false;

  const endRecord = (nextLine) => {
    records.push({ cells, line: rowLine, empty: !recordHasContent });
    cells = 1;
    rowLine = nextLine;
    recordHasContent = false;
    fieldHasContent = false;
    afterQuote = false;
  };

  while (i < input.length) {
    const char = input[i];

    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          recordHasContent = true;
          i += 2;
          column += 2;
          continue;
        }
        quoted = false;
        afterQuote = true;
        i += 1;
        column += 1;
        continue;
      }
      if (char === '\r' || char === '\n') {
        if (char === '\r' && input[i + 1] === '\n') i += 1;
        line += 1;
        column = 1;
      } else column += 1;
      recordHasContent = true;
      i += 1;
      continue;
    }

    if (char === '"') {
      if (fieldHasContent) {
        problems.push({ line, column, severity: 'error', message: 'A quote stands inside an unquoted field. Wrap the whole value in quotes, or double the quote.' });
        fieldHasContent = true;
        recordHasContent = true;
        i += 1;
        column += 1;
        continue;
      }
      quoted = true;
      quoteLine = line;
      recordHasContent = true;
      i += 1;
      column += 1;
      continue;
    }

    if (afterQuote && char !== delimiter && char !== '\r' && char !== '\n') {
      problems.push({
        line,
        column,
        severity: isWhitespace(char) ? 'warn' : 'error',
        message: 'A value continues after a closing quote. A quote inside a quoted field is written as two quotes.',
      });
      afterQuote = false;
      fieldHasContent = true;
      i += 1;
      column += 1;
      continue;
    }

    if (char === delimiter) {
      cells += 1;
      fieldHasContent = false;
      afterQuote = false;
      recordHasContent = true;
      i += 1;
      column += 1;
      continue;
    }

    if (char === '\r' || char === '\n') {
      if (char === '\r' && input[i + 1] === '\n') {
        lineEndings.crlf += 1;
        i += 1;
      } else if (char === '\r') lineEndings.cr += 1;
      else lineEndings.lf += 1;
      i += 1;
      line += 1;
      column = 1;
      endRecord(line);
      continue;
    }

    if (!isWhitespace(char)) {
      recordHasContent = true;
      fieldHasContent = true;
    }
    i += 1;
    column += 1;
  }

  if (quoted) {
    problems.push({ line: quoteLine, column: 1, severity: 'error', message: 'A quoted field is never closed. Add the missing closing quote.' });
  }
  if (cells > 1 || recordHasContent) records.push({ cells, line: rowLine, empty: !recordHasContent });
  while (records.length && records[records.length - 1].empty && records[records.length - 1].cells === 1) records.pop();

  return { records, problems, lineEndings, bom };
}

/** Writes delimited text, optionally quoting every field and choosing the line ending. */
export function serializeDelimited(rows, { delimiter = ',', quoteAll = false, lineEnding = '\r\n' } = {}) {
  const escape = (value) => {
    const text = String(value ?? '');
    if (quoteAll) return `"${text.replace(/"/g, '""')}"`;
    if (/["\r\n]|^\s|\s$/.test(text) || text.includes(delimiter)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  };
  return rows.map((row) => row.map(escape).join(delimiter)).join(lineEnding);
}

/** A rounded axis range with steps of 1, 2, 5 or 10 times a power of ten. */
export function niceScale(min, max, count = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1, step: 1, ticks: [0, 1] };
  let low = min;
  let high = max;
  if (low === high) {
    const pad = Math.abs(low) || 1;
    low -= pad;
    high += pad;
  }
  const rough = (high - low) / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(rough));
  const error = rough / power;
  const step = (error >= 7.5 ? 10 : error >= 3.5 ? 5 : error >= 1.5 ? 2 : 1) * power;
  const start = Math.floor(low / step) * step;
  const end = Math.ceil(high / step) * step;
  const ticks = [];
  for (let value = start; value <= end + step / 2; value += step) ticks.push(Number(value.toPrecision(12)));
  return { min: start, max: end, step, ticks };
}
