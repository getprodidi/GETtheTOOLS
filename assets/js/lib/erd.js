// Pure-JS DBML and SQL DDL schema parser, auto-layout, DDL emitter, and SVG ERD renderer.

export const SAMPLE_DBML = `Table users {
  id integer [pk, increment]
  email varchar(255) [unique, not null]
  full_name varchar(120) [not null]
  role varchar(32) [default: 'member']
  created_at timestamp [not null]
}

Table projects {
  id integer [pk, increment]
  owner_id integer [not null, ref: > users.id]
  slug varchar(80) [unique, not null]
  title varchar(160) [not null]
  archived boolean [default: false]
}

Table tasks {
  id integer [pk, increment]
  project_id integer [not null, ref: > projects.id]
  assignee_id integer [ref: > users.id]
  title varchar(200) [not null]
  status varchar(24) [default: 'todo']
  due_date date
}

Table comments {
  id integer [pk, increment]
  task_id integer [not null]
  author_id integer [not null]
  body text [not null]
  created_at timestamp [not null]
}

Ref: comments.task_id > tasks.id
Ref: comments.author_id > users.id`;

function cleanIdent(raw) {
  return String(raw || '').trim().replace(/^[`"\[]|[`"\]]$/g, '');
}

function parseSqlCreateTables(src) {
  const tables = [];
  const refs = [];
  const createRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([`"[\]\w.]+)\s*\(([\s\S]*?)\)\s*;/gi;
  let m;
  while ((m = createRe.exec(src)) !== null) {
    const name = cleanIdent(m[1].split('.').pop());
    const body = m[2];
    const columns = [];
    const pkCols = new Set();
    const lines = [];
    let depth = 0;
    let cur = '';
    for (const ch of body) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        lines.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) lines.push(cur.trim());

    for (const rawLine of lines) {
      const line = rawLine.replace(/--.*$/, '').trim();
      if (!line) continue;
      const pkMatch = line.match(/^(?:CONSTRAINT\s+\S+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i);
      if (pkMatch) {
        pkMatch[1].split(',').forEach((c) => pkCols.add(cleanIdent(c)));
        continue;
      }
      const fkMatch = line.match(/^(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([`"[\]\w.]+)\s*\(([^)]+)\)/i);
      if (fkMatch) {
        const fromCol = cleanIdent(fkMatch[1].split(',')[0]);
        const toTable = cleanIdent(fkMatch[2].split('.').pop());
        const toCol = cleanIdent(fkMatch[3].split(',')[0]);
        refs.push({ fromTable: name, fromCol, toTable, toCol, cardinality: '>' });
        continue;
      }
      if (/^(?:CONSTRAINT|UNIQUE|CHECK|INDEX|KEY)\b/i.test(line)) continue;
      const colMatch = line.match(/^([`"[\]\w]+)\s+([a-zA-Z0-9_]+(?:\s*\([^)]*\))?)(.*)$/);
      if (!colMatch) continue;
      const colName = cleanIdent(colMatch[1]);
      const colType = colMatch[2].trim();
      const rest = colMatch[3] || '';
      const pk = /\bPRIMARY\s+KEY\b/i.test(rest);
      const unique = /\bUNIQUE\b/i.test(rest);
      const notNull = pk || /\bNOT\s+NULL\b/i.test(rest);
      const inc = /\b(?:AUTO_INCREMENT|AUTOINCREMENT|SERIAL)\b/i.test(line);
      const defMatch = rest.match(/\bDEFAULT\s+([^\s,]+)/i);
      const inlineRef = rest.match(/\bREFERENCES\s+([`"[\]\w.]+)\s*\(([^)]+)\)/i);
      if (inlineRef) {
        refs.push({
          fromTable: name,
          fromCol: colName,
          toTable: cleanIdent(inlineRef[1].split('.').pop()),
          toCol: cleanIdent(inlineRef[2]),
          cardinality: '>',
        });
      }
      columns.push({
        name: colName,
        type: colType,
        pk,
        fk: Boolean(inlineRef),
        unique,
        notNull,
        increment: inc,
        defaultVal: defMatch ? defMatch[1] : '',
      });
    }
    for (const col of columns) {
      if (pkCols.has(col.name)) { col.pk = true; col.notNull = true; }
    }
    tables.push({ name, columns });
  }
  return { tables, refs };
}

function parseDbml(src) {
  const tables = [];
  const refs = [];
  const cleaned = src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

  const tableRe = /Table\s+([`"\w.]+)(?:\s+as\s+\w+)?\s*\{([\s\S]*?)\}/gi;
  let m;
  while ((m = tableRe.exec(cleaned)) !== null) {
    const name = cleanIdent(m[1].split('.').pop());
    const body = m[2];
    const columns = [];
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || /^(?:indexes|note)\b/i.test(line) || line === '{' || line === '}') continue;
      const colMatch = line.match(/^([`"\w]+)\s+([a-zA-Z0-9_]+(?:\([^)]*\))?)(?:\s*\[([^\]]*)\])?/);
      if (!colMatch) continue;
      const colName = cleanIdent(colMatch[1]);
      const colType = colMatch[2].trim();
      const attrStr = colMatch[3] || '';
      const pk = /\b(?:pk|primary\s+key)\b/i.test(attrStr);
      const unique = /\bunique\b/i.test(attrStr);
      const notNull = pk || /\bnot\s+null\b/i.test(attrStr);
      const increment = /\bincrement\b/i.test(attrStr);
      const defMatch = attrStr.match(/\bdefault\s*:\s*([^,\]]+)/i);
      const refMatch = attrStr.match(/\bref\s*:\s*([<>-])\s*([`"\w]+)\.([`"\w]+)/i);
      if (refMatch) {
        refs.push({
          fromTable: name,
          fromCol: colName,
          toTable: cleanIdent(refMatch[2]),
          toCol: cleanIdent(refMatch[3]),
          cardinality: refMatch[1],
        });
      }
      columns.push({
        name: colName,
        type: colType,
        pk,
        fk: Boolean(refMatch),
        unique,
        notNull,
        increment,
        defaultVal: defMatch ? defMatch[1].trim() : '',
      });
    }
    tables.push({ name, columns });
  }

  const refRe = /Ref(?:\s+\w+)?\s*:\s*([`"\w]+)\.([`"\w]+)\s*([<>-])\s*([`"\w]+)\.([`"\w]+)/gi;
  while ((m = refRe.exec(cleaned)) !== null) {
    refs.push({
      fromTable: cleanIdent(m[1]),
      fromCol: cleanIdent(m[2]),
      cardinality: m[3],
      toTable: cleanIdent(m[4]),
      toCol: cleanIdent(m[5]),
    });
  }

  return { tables, refs };
}

export function parseSchema(source) {
  const text = String(source || '').trim();
  if (!text) return { format: 'dbml', tables: [], refs: [] };
  const isSql = /\bCREATE\s+TABLE\b/i.test(text);
  const parsed = isSql ? parseSqlCreateTables(text) : parseDbml(text);
  const tableMap = new Map(parsed.tables.map((t) => [t.name, t]));
  const dedupedRefs = [];
  const seen = new Set();
  for (const r of parsed.refs) {
    const key = `${r.fromTable}.${r.fromCol}->${r.toTable}.${r.toCol}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (tableMap.has(r.fromTable)) {
      const col = tableMap.get(r.fromTable).columns.find((c) => c.name === r.fromCol);
      if (col) col.fk = true;
    }
    if (tableMap.has(r.fromTable) && tableMap.has(r.toTable)) {
      dedupedRefs.push(r);
    }
  }
  return { format: isSql ? 'sql' : 'dbml', tables: parsed.tables, refs: dedupedRefs };
}

export function layoutSchema(tables, positions = {}) {
  const CARD_W = 248;
  const ROW_H = 26;
  const HEAD_H = 36;
  const GAP_X = 72;
  const GAP_Y = 56;
  const cols = Math.max(1, Math.ceil(Math.sqrt(tables.length || 1)));
  const nodes = [];
  const colHeights = Array(cols).fill(32);

  tables.forEach((table, idx) => {
    const h = HEAD_H + Math.max(1, table.columns.length) * ROW_H + 10;
    const colIdx = idx % cols;
    const existing = positions[table.name];
    const x = existing ? existing.x : 32 + colIdx * (CARD_W + GAP_X);
    const y = existing ? existing.y : colHeights[colIdx];
    colHeights[colIdx] += h + GAP_Y;
    nodes.push({ table, x, y, w: CARD_W, h, headH: HEAD_H, rowH: ROW_H });
  });
  return nodes;
}

function mapType(type, dialect) {
  const t = String(type || 'text').toLowerCase();
  if (dialect === 'sqlite') {
    if (/int|serial|bool/.test(t)) return 'INTEGER';
    if (/float|double|real|dec|num/.test(t)) return 'REAL';
    if (/blob|bytea/.test(t)) return 'BLOB';
    return 'TEXT';
  }
  if (dialect === 'postgres') {
    if (t === 'datetime') return 'TIMESTAMP';
    if (t === 'bool') return 'BOOLEAN';
    return type.toUpperCase();
  }
  if (dialect === 'mysql') {
    if (t === 'boolean' || t === 'bool') return 'TINYINT(1)';
    if (t === 'timestamp') return 'DATETIME';
    return type.toUpperCase();
  }
  return type;
}

export function emitSqlDdl(schema, dialect = 'postgres') {
  const q = (id) => (dialect === 'mysql' ? `\`${id}\`` : `"${id}"`);
  const blocks = [];
  for (const table of schema.tables) {
    const lines = [];
    const tableRefs = schema.refs.filter((r) => r.fromTable === table.name);
    for (const col of table.columns) {
      let colType = mapType(col.type, dialect);
      if (col.increment && dialect === 'postgres' && /int/i.test(col.type)) colType = 'SERIAL';
      const parts = [`  ${q(col.name)} ${colType}`];
      if (col.pk) parts.push('PRIMARY KEY');
      if (col.increment && dialect === 'mysql') parts.push('AUTO_INCREMENT');
      if (col.increment && dialect === 'sqlite' && col.pk) parts.push('AUTOINCREMENT');
      if (col.notNull && !col.pk) parts.push('NOT NULL');
      if (col.unique && !col.pk) parts.push('UNIQUE');
      if (col.defaultVal) parts.push(`DEFAULT ${col.defaultVal}`);
      lines.push(parts.join(' '));
    }
    for (const ref of tableRefs) {
      lines.push(`  FOREIGN KEY (${q(ref.fromCol)}) REFERENCES ${q(ref.toTable)} (${q(ref.toCol)})`);
    }
    blocks.push(`CREATE TABLE ${q(table.name)} (\n${lines.join(',\n')}\n);`);
  }
  return blocks.join('\n\n');
}

function escXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderErdSvg(nodes, refs, { dark = true } = {}) {
  const maxX = Math.max(720, ...nodes.map((n) => n.x + n.w + 48));
  const maxY = Math.max(460, ...nodes.map((n) => n.y + n.h + 48));
  const bg = dark ? '#0b0b0e' : '#f6f6f8';
  const card = dark ? '#131318' : '#ffffff';
  const head = dark ? '#1d1d24' : '#ececf0';
  const border = dark ? '#3e3e4a' : '#8b8b98';
  const line = dark ? '#262630' : '#e2e2e8';
  const ink = dark ? '#f4f4f6' : '#0b0b0e';
  const muted = dark ? '#9a9aa8' : '#5c5c66';
  const edge = dark ? '#d4d6de' : '#24242c';

  const nodeMap = new Map(nodes.map((n) => [n.table.name, n]));
  const edgesSvg = refs.map((ref) => {
    const a = nodeMap.get(ref.fromTable);
    const b = nodeMap.get(ref.toTable);
    if (!a || !b) return '';
    const aIdx = Math.max(0, a.table.columns.findIndex((c) => c.name === ref.fromCol));
    const bIdx = Math.max(0, b.table.columns.findIndex((c) => c.name === ref.toCol));
    const ay = a.y + a.headH + aIdx * a.rowH + a.rowH / 2;
    const by = b.y + b.headH + bIdx * b.rowH + b.rowH / 2;
    const aRight = a.x + a.w / 2 <= b.x + b.w / 2;
    const ax = aRight ? a.x + a.w : a.x;
    const bx = aRight ? b.x : b.x + b.w;
    const dx = Math.max(44, Math.abs(bx - ax) * 0.45);
    const c1x = aRight ? ax + dx : ax - dx;
    const c2x = aRight ? bx - dx : bx + dx;
    return `<g class="erd-edge">
      <path d="M ${ax} ${ay} C ${c1x} ${ay}, ${c2x} ${by}, ${bx} ${by}" fill="none" stroke="${edge}" stroke-width="1.6" opacity="0.85"/>
      <circle cx="${ax}" cy="${ay}" r="3.5" fill="${edge}"/>
      <circle cx="${bx}" cy="${by}" r="3.5" fill="${card}" stroke="${edge}" stroke-width="1.6"/>
    </g>`;
  }).join('');

  const cardsSvg = nodes.map((n) => {
    const rowsSvg = n.table.columns.map((c, idx) => {
      const ry = n.y + n.headH + idx * n.rowH;
      const badge = c.pk ? 'PK' : c.fk ? 'FK' : c.unique ? 'UQ' : '';
      return `<g>
        ${idx > 0 ? `<line x1="${n.x}" y1="${ry}" x2="${n.x + n.w}" y2="${ry}" stroke="${line}" stroke-width="1"/>` : ''}
        ${badge ? `<rect x="${n.x + 10}" y="${ry + 6}" width="24" height="14" rx="3" fill="${head}" stroke="${border}" stroke-width="0.8"/><text x="${n.x + 22}" y="${ry + 16.5}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9" font-weight="700" fill="${ink}">${badge}</text>` : ''}
        <text x="${n.x + (badge ? 42 : 12)}" y="${ry + 17}" font-family="system-ui,sans-serif" font-size="12" font-weight="${c.pk ? '700' : '500'}" fill="${ink}">${escXml(c.name)}</text>
        <text x="${n.x + n.w - 10}" y="${ry + 17}" text-anchor="end" font-family="ui-monospace,monospace" font-size="10.5" fill="${muted}">${escXml(c.type)}</text>
      </g>`;
    }).join('');

    return `<g class="erd-node" data-table="${escXml(n.table.name)}" style="cursor:grab">
      <rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" fill="${card}" stroke="${border}" stroke-width="1.2"/>
      <path d="M ${n.x} ${n.y + 10} Q ${n.x} ${n.y} ${n.x + 10} ${n.y} L ${n.x + n.w - 10} ${n.y} Q ${n.x + n.w} ${n.y} ${n.x + n.w} ${n.y + 10} L ${n.x + n.w} ${n.y + n.headH} L ${n.x} ${n.y + n.headH} Z" fill="${head}"/>
      <line x1="${n.x}" y1="${n.y + n.headH}" x2="${n.x + n.w}" y2="${n.y + n.headH}" stroke="${border}" stroke-width="1"/>
      <text x="${n.x + 12}" y="${n.y + 23}" font-family="system-ui,sans-serif" font-size="13" font-weight="700" fill="${ink}">${escXml(n.table.name)}</text>
      <text x="${n.x + n.w - 10}" y="${n.y + 22}" text-anchor="end" font-family="ui-monospace,monospace" font-size="10" fill="${muted}">${n.table.columns.length} cols</text>
      ${rowsSvg}
    </g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${maxX}" height="${maxY}" viewBox="0 0 ${maxX} ${maxY}"><rect width="100%" height="100%" fill="${bg}"/>${edgesSvg}${cardsSvg}</svg>`;
}
