// SQL formatter/minifier and Markdown table builder. Pure JS, zero DOM access.

const CLAUSE_BREAKS = new Set([
  'SELECT', 'FROM', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT', 'OFFSET',
  'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'FULL JOIN', 'CROSS JOIN', 'JOIN',
  'ON', 'UNION', 'UNION ALL', 'INSERT INTO', 'VALUES', 'UPDATE', 'SET',
  'DELETE FROM', 'CREATE TABLE', 'ALTER TABLE', 'AND', 'OR',
]);

const SINGLE_KEYWORDS = new Set([
  'SELECT', 'DISTINCT', 'FROM', 'WHERE', 'GROUP', 'BY', 'HAVING', 'ORDER', 'ASC', 'DESC',
  'LIMIT', 'OFFSET', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS', 'JOIN', 'ON', 'AS', 'IN',
  'IS', 'NOT', 'NULL', 'AND', 'OR', 'UNION', 'ALL', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'ALTER', 'DROP',
  'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COALESCE', 'TRUE', 'FALSE',
]);

function tokenizeSql(sql) {
  const src = String(sql ?? '');
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      while (i < src.length && /\s/.test(src[i])) i += 1;
      tokens.push({ type: 'ws', value: ' ' });
    } else if (src.startsWith('--', i)) {
      const end = src.indexOf('\n', i);
      const val = end < 0 ? src.slice(i) : src.slice(i, end);
      tokens.push({ type: 'comment', value: val });
      i = end < 0 ? src.length : end;
    } else if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2);
      const val = end < 0 ? src.slice(i) : src.slice(i, end + 2);
      tokens.push({ type: 'comment', value: val });
      i = end < 0 ? src.length : end + 2;
    } else if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === quote && src[j + 1] === quote) {
          j += 2;
        } else if (src[j] === '\\' && quote === "'") {
          j += 2;
        } else if (src[j] === quote) {
          j += 1;
          break;
        } else {
          j += 1;
        }
      }
      tokens.push({ type: 'string', value: src.slice(i, j) });
      i = j;
    } else if ('(),;.'.includes(ch)) {
      tokens.push({ type: 'punct', value: ch });
      i += 1;
    } else {
      const wordMatch = src.slice(i).match(/^[A-Za-z_][A-Za-z0-9_$]*/);
      if (wordMatch) {
        tokens.push({ type: 'word', value: wordMatch[0] });
        i += wordMatch[0].length;
      } else {
        const otherMatch = src.slice(i).match(/^(?:[0-9]+(?:\.[0-9]+)?|<>|!=|<=|>=|.)/);
        tokens.push({ type: 'other', value: otherMatch[0] });
        i += otherMatch[0].length;
      }
    }
  }
  return tokens;
}

export function formatSql(sql, { indent = 2, uppercase = true } = {}) {
  const tokens = tokenizeSql(sql).filter((t) => t.type !== 'ws');
  if (!tokens.length) return '';

  const kw = (word) => (uppercase ? word.toUpperCase() : word.toLowerCase());
  const merged = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const cur = tokens[i];
    const next = tokens[i + 1];
    if (cur.type === 'word' && next?.type === 'word') {
      const pair = `${cur.value.toUpperCase()} ${next.value.toUpperCase()}`;
      if (CLAUSE_BREAKS.has(pair)) {
        merged.push({ type: 'clause', value: pair });
        i += 1;
        continue;
      }
    }
    if (cur.type === 'word' && CLAUSE_BREAKS.has(cur.value.toUpperCase())) {
      merged.push({ type: 'clause', value: cur.value.toUpperCase() });
    } else {
      merged.push(cur);
    }
  }

  let out = '';
  let depth = 0;
  const pad = () => ' '.repeat(depth * indent);

  for (let i = 0; i < merged.length; i += 1) {
    const tok = merged[i];
    const prev = merged[i - 1];
    if (tok.type === 'clause') {
      const isIndented = tok.value === 'AND' || tok.value === 'OR';
      const prefix = out ? `\n${pad()}${isIndented ? ' '.repeat(indent) : ''}` : pad();
      out += prefix + (uppercase ? tok.value : tok.value.toLowerCase());
    } else if (tok.type === 'comment') {
      out += (out ? `\n${pad()}` : '') + tok.value + '\n' + pad();
    } else if (tok.type === 'punct' && tok.value === '(') {
      depth += 1;
      out += (prev?.type === 'word' ? '' : ' ') + '(';
    } else if (tok.type === 'punct' && tok.value === ')') {
      depth = Math.max(0, depth - 1);
      out += ')';
    } else if (tok.type === 'punct' && tok.value === '.') {
      out += '.';
    } else if (tok.type === 'punct' && tok.value === ',') {
      out += `,\n${pad()}${' '.repeat(indent)}`;
    } else if (tok.type === 'punct' && tok.value === ';') {
      out += ';\n';
    } else {
      const text = tok.type === 'word' && SINGLE_KEYWORDS.has(tok.value.toUpperCase())
        ? kw(tok.value)
        : tok.value;
      const needsSpace = out && !out.endsWith('\n') && !out.endsWith(' ') && !out.endsWith('(') && !out.endsWith('.');
      out += (needsSpace ? ' ' : '') + text;
    }
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function minifySql(sql) {
  const tokens = tokenizeSql(sql).filter((t) => t.type !== 'comment');
  let out = '';
  for (const tok of tokens) {
    if (tok.type === 'ws') {
      if (out && !out.endsWith(' ') && !out.endsWith(',') && !out.endsWith('(') && !out.endsWith('.')) out += ' ';
    } else if (tok.type === 'punct') {
      out = out.trimEnd() + tok.value;
    } else {
      out += tok.value;
    }
  }
  return out.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
}

export function buildMarkdownTable(headers, rows, alignments = []) {
  const colCount = Math.max(1, headers.length, ...rows.map((r) => r.length));
  const escCell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
  const norm = (row) => Array.from({ length: colCount }, (_, i) => escCell(row[i] ?? ''));
  const head = norm(headers);
  const body = rows.map(norm);
  const sep = Array.from({ length: colCount }, (_, i) => {
    const a = alignments[i] || 'left';
    if (a === 'center') return ':---:';
    if (a === 'right') return '---:';
    return '---';
  });
  const widths = Array.from({ length: colCount }, (_, i) => Math.max(
    head[i].length,
    sep[i].length,
    ...body.map((r) => r[i].length),
  ));
  const formatRow = (cells, fill = ' ') => `| ${cells.map((c, i) => c.padEnd(widths[i], fill)).join(' | ')} |`;
  const sepRow = `| ${sep.map((s, i) => {
    if (s === ':---:') return `:${'-'.repeat(Math.max(3, widths[i] - 2))}:`;
    if (s === '---:') return `${'-'.repeat(Math.max(3, widths[i] - 1))}:`;
    return '-'.repeat(Math.max(3, widths[i]));
  }).join(' | ')} |`;
  return [formatRow(head), sepRow, ...body.map((r) => formatRow(r))].join('\n');
}
