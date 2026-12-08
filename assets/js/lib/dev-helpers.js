// Pure developer and data transformation helpers: JSON flatten/TypeScript, SQL INSERTs,
// INI/.env conversion, SemVer math, IPv6 arithmetic, XML/HTML formatters, ROT/binary/Unicode codecs, and CSP builder.

/* ---------- JSON flatten / unflatten ---------- */

export function flattenJson(value, { separator = '.' } = {}) {
  const out = {};
  const walk = (node, prefix) => {
    if (Array.isArray(node)) {
      if (!node.length && prefix) { out[prefix] = []; return; }
      node.forEach((item, i) => walk(item, prefix ? `${prefix}${separator}${i}` : String(i)));
    } else if (node && typeof node === 'object') {
      const keys = Object.keys(node);
      if (!keys.length && prefix) { out[prefix] = {}; return; }
      for (const k of keys) walk(node[k], prefix ? `${prefix}${separator}${k}` : k);
    } else if (prefix) {
      out[prefix] = node;
    } else {
      out['$'] = node;
    }
  };
  walk(value, '');
  return out;
}

export function unflattenJson(flat, { separator = '.' } = {}) {
  if (!flat || typeof flat !== 'object' || Array.isArray(flat)) throw new Error('Expected a flat JSON object.');
  if (Object.keys(flat).length === 1 && '$' in flat) return flat['$'];
  const root = Object.keys(flat).every((k) => /^\d+($|[.\[])/.test(k)) && Object.keys(flat).length ? [] : {};
  for (const [fullKey, val] of Object.entries(flat)) {
    const parts = fullKey.split(separator).filter(Boolean);
    let cur = root;
    for (let i = 0; i < parts.length; i += 1) {
      const seg = parts[i];
      const nextIsIndex = i + 1 < parts.length && /^\d+$/.test(parts[i + 1]);
      if (i === parts.length - 1) {
        cur[seg] = val;
      } else {
        if (cur[seg] == null || typeof cur[seg] !== 'object') cur[seg] = nextIsIndex ? [] : {};
        cur = cur[seg];
      }
    }
  }
  return root;
}

/* ---------- JSON to TypeScript ---------- */

const pascal = (s) => String(s || 'Item').replace(/[^a-zA-Z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^(\d)/, '_$1') || 'Item';
const safeProp = (k) => (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k));

export function jsonToTypeScript(value, rootName = 'Root') {
  const ifaces = [];
  const seen = new Map();

  function typeOf(node, hint) {
    if (node === null) return 'null';
    if (Array.isArray(node)) {
      if (!node.length) return 'unknown[]';
      const itemTypes = [...new Set(node.map((item) => typeOf(item, hint.endsWith('s') ? hint.slice(0, -1) : `${hint}Item`)))];
      return itemTypes.length === 1
        ? (itemTypes[0].includes('|') ? `(${itemTypes[0]})[]` : `${itemTypes[0]}[]`)
        : `(${itemTypes.join(' | ')})[]`;
    }
    if (typeof node === 'object') {
      const keys = Object.keys(node);
      if (!keys.length) return 'Record<string, unknown>';
      let name = pascal(hint);
      let n = 2;
      while (seen.has(name)) {
        name = `${pascal(hint)}${n++}`;
      }
      seen.set(name, true);
      const lines = keys.map((k) => `  ${safeProp(k)}: ${typeOf(node[k], k)};`);
      ifaces.push(`export interface ${name} {\n${lines.join('\n')}\n}`);
      return name;
    }
    return typeof node;
  }

  const rootType = typeOf(value, rootName);
  if (Array.isArray(value) || typeof value !== 'object' || value === null) {
    return `${ifaces.join('\n\n')}${ifaces.length ? '\n\n' : ''}export type ${pascal(rootName)} = ${rootType};`;
  }
  return ifaces.join('\n\n');
}

/* ---------- SQL INSERT generator ---------- */

function sqlIdent(name, dialect) {
  const clean = String(name || 'col').replace(/[\0\r\n]/g, '');
  if (dialect === 'mysql') return `\`${clean.replace(/`/g, '``')}\``;
  if (dialect === 'mssql') return `[${clean.replace(/\]/g, ']]')}]`;
  return `"${clean.replace(/"/g, '""')}"`;
}

function sqlVal(v) {
  if (v === null || v === undefined || v === '') return 'NULL';
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return `'${String(v).replace(/'/g, "''")}'`;
}

export function rowsToSql({ table = 'records', headers, rows, dialect = 'postgres', includeCreate = true, batchSize = 1 } = {}) {
  if (!headers?.length) throw new Error('At least one column header is required.');
  const tbl = sqlIdent(table, dialect);
  const cols = headers.map((h) => sqlIdent(h, dialect)).join(', ');
  const out = [];

  if (includeCreate) {
    const colDefs = headers.map((h, ci) => {
      const vals = rows.map((r) => r[ci]).filter((x) => x !== null && x !== undefined && x !== '');
      let type = 'TEXT';
      if (vals.length && vals.every((x) => typeof x === 'boolean' || x === 'true' || x === 'false')) type = 'BOOLEAN';
      else if (vals.length && vals.every((x) => typeof x === 'number' && Number.isInteger(x))) type = 'INTEGER';
      else if (vals.length && vals.every((x) => typeof x === 'number' && Number.isFinite(x))) type = 'DOUBLE PRECISION';
      return `  ${sqlIdent(h, dialect)} ${type}`;
    });
    out.push(`CREATE TABLE IF NOT EXISTS ${tbl} (\n${colDefs.join(',\n')}\n);\n`);
  }

  const size = Math.max(1, batchSize | 0);
  for (let i = 0; i < rows.length; i += size) {
    const slice = rows.slice(i, i + size);
    const values = slice.map((r) => `(${headers.map((_, idx) => sqlVal(r[idx])).join(', ')})`).join(',\n  ');
    out.push(`INSERT INTO ${tbl} (${cols}) VALUES\n  ${values};`);
  }
  return out.join('\n');
}

/* ---------- INI / .env parser & serializer ---------- */

function coerceIniVal(raw) {
  const s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1, -1);
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s !== '' && /^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
  return s;
}

export function parseIniEnv(text) {
  const result = {};
  let section = '';
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const sec = /^\[([^\]]+)\]$/.exec(line);
    if (sec) {
      section = sec[1].trim();
      result[section] ??= {};
      continue;
    }
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).replace(/^export\s+/, '').trim();
    const val = coerceIniVal(line.slice(eq + 1));
    if (section) result[section][key] = val;
    else result[key] = val;
  }
  return result;
}

export function toIniEnv(obj, format = 'ini') {
  const lines = [];
  const fmtVal = (v) => (typeof v === 'string' && (/[\s#;]/.test(v) || v === '') ? JSON.stringify(v) : String(v ?? ''));
  if (format === 'env') {
    const walk = (node, prefix) => {
      for (const [k, v] of Object.entries(node || {})) {
        const key = prefix ? `${prefix}_${k}` : k;
        if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, key);
        else lines.push(`${key.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}=${fmtVal(v)}`);
      }
    };
    walk(obj, '');
    return lines.join('\n');
  }
  const sections = [];
  for (const [k, v] of Object.entries(obj || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) sections.push([k, v]);
    else lines.push(`${k} = ${fmtVal(v)}`);
  }
  for (const [sec, vals] of sections) {
    if (lines.length) lines.push('');
    lines.push(`[${sec}]`);
    for (const [k, v] of Object.entries(vals)) lines.push(`${k} = ${fmtVal(v)}`);
  }
  return lines.join('\n');
}

/* ---------- SemVer parser, compare & npm ranges ---------- */

export function parseSemver(input) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/.exec(String(input ?? '').trim());
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [],
    build: m[5] || '',
    raw: `${m[1]}.${m[2]}.${m[3]}${m[4] ? `-${m[4]}` : ''}${m[5] ? `+${m[5]}` : ''}`,
  };
}

export function compareSemver(aStr, bStr) {
  const a = typeof aStr === 'string' ? parseSemver(aStr) : aStr;
  const b = typeof bStr === 'string' ? parseSemver(bStr) : bStr;
  if (!a || !b) throw new Error('Invalid SemVer version.');
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (!a.prerelease.length && b.prerelease.length) return 1;
  if (a.prerelease.length && !b.prerelease.length) return -1;
  const len = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    if (a.prerelease[i] === undefined) return -1;
    if (b.prerelease[i] === undefined) return 1;
    const x = a.prerelease[i];
    const y = b.prerelease[i];
    if (x === y) continue;
    if (typeof x === 'number' && typeof y === 'number') return x - y;
    if (typeof x === 'number') return -1;
    if (typeof y === 'number') return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

export function bumpSemver(version, kind, preid = 'alpha') {
  const p = parseSemver(version);
  if (!p) throw new Error('Enter a valid SemVer string like 1.4.2.');
  if (kind === 'major') return `${p.major + 1}.0.0`;
  if (kind === 'minor') return `${p.major}.${p.minor + 1}.0`;
  if (kind === 'patch') return `${p.major}.${p.minor}.${p.prerelease.length ? p.patch : p.patch + 1}`;
  if (kind === 'prerelease') {
    if (p.prerelease.length) {
      const last = p.prerelease.at(-1);
      const next = typeof last === 'number' ? [...p.prerelease.slice(0, -1), last + 1] : [...p.prerelease, 0];
      return `${p.major}.${p.minor}.${p.patch}-${next.join('.')}`;
    }
    return `${p.major}.${p.minor}.${p.patch + 1}-${preid}.0`;
  }
  return p.raw;
}

function matchSingleComparator(ver, comp) {
  if (comp === '*' || comp === 'x' || comp === 'X') return true;
  if (comp.startsWith('^')) {
    const base = parseSemver(comp.slice(1));
    if (!base) return false;
    if (compareSemver(ver, base) < 0) return false;
    const upper = base.major > 0
      ? `${base.major + 1}.0.0`
      : base.minor > 0
        ? `0.${base.minor + 1}.0`
        : `0.0.${base.patch + 1}`;
    return compareSemver(ver, upper) < 0;
  }
  if (comp.startsWith('~')) {
    const base = parseSemver(comp.slice(1));
    if (!base) return false;
    return compareSemver(ver, base) >= 0 && compareSemver(ver, `${base.major}.${base.minor + 1}.0`) < 0;
  }
  const m = /^(>=|<=|>|<|=)?\s*(.+)$/.exec(comp);
  if (!m) return false;
  const target = parseSemver(m[2]);
  if (!target) return false;
  const cmp = compareSemver(ver, target);
  if (m[1] === '>=') return cmp >= 0;
  if (m[1] === '<=') return cmp <= 0;
  if (m[1] === '>') return cmp > 0;
  if (m[1] === '<') return cmp < 0;
  return cmp === 0;
}

export function satisfiesSemverRange(version, range) {
  const v = parseSemver(version);
  if (!v) return false;
  const branches = String(range ?? '').trim().split(/\s*\|\|\s*/).filter(Boolean);
  if (!branches.length) return false;
  return branches.some((branch) => {
    const hyphen = branch.match(/^(\S+)\s+-\s+(\S+)$/);
    if (hyphen) return matchSingleComparator(v, `>=${hyphen[1]}`) && matchSingleComparator(v, `<=${hyphen[2]}`);
    const parts = branch.trim().split(/\s+/);
    return parts.every((part) => matchSingleComparator(v, part));
  });
}

/* ---------- IPv6 BigInt parser & CIDR calculator ---------- */

export function parseIpv6(raw) {
  let addr = String(raw ?? '').trim().split('%')[0];
  let prefix = null;
  if (addr.includes('/')) {
    const [a, p] = addr.split('/');
    addr = a;
    if (!/^\d+$/.test(p) || Number(p) < 0 || Number(p) > 128) throw new Error('Prefix must be between /0 and /128.');
    prefix = Number(p);
  }
  const halves = addr.split('::');
  if (halves.length > 2) throw new Error('IPv6 addresses can contain "::" at most once.');
  const parsePart = (part) => {
    if (!part) return [];
    const tokens = part.split(':');
    const words = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (tok.includes('.') && i === tokens.length - 1 && halves.length === 1 ? true : tok.includes('.')) {
        const ipv4 = tok.split('.').map(Number);
        if (ipv4.length !== 4 || ipv4.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) throw new Error('Invalid embedded IPv4 address.');
        words.push((ipv4[0] << 8) | ipv4[1], (ipv4[2] << 8) | ipv4[3]);
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(tok)) throw new Error(`Invalid IPv6 hextet "${tok}".`);
        words.push(parseInt(tok, 16));
      }
    }
    return words;
  };
  let groups;
  if (halves.length === 2) {
    const left = parsePart(halves[0]);
    const right = parsePart(halves[1]);
    const missing = 8 - (left.length + right.length);
    if (missing < 1) throw new Error('Too many groups around "::".');
    groups = [...left, ...Array(missing).fill(0), ...right];
  } else {
    groups = parsePart(halves[0]);
    if (groups.length !== 8) throw new Error('Full IPv6 addresses need 8 groups.');
  }
  const int = groups.reduce((acc, g) => (acc << 16n) | BigInt(g), 0n);
  return { groups, int, prefix };
}

export const expandIpv6 = (groups) => groups.map((g) => g.toString(16).padStart(4, '0')).join(':');

export function compressIpv6(groups) {
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i += 1) {
    if (groups[i] === 0) {
      if (curStart < 0) { curStart = i; curLen = 1; }
      else curLen += 1;
      if (curLen > bestLen) { bestStart = curStart; bestLen = curLen; }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) return groups.map((g) => g.toString(16)).join(':');
  const left = groups.slice(0, bestStart).map((g) => g.toString(16)).join(':');
  const right = groups.slice(bestStart + bestLen).map((g) => g.toString(16)).join(':');
  return `${left}::${right}`;
}

export function bigIntToIpv6Groups(v) {
  const out = [];
  let rem = v;
  for (let i = 7; i >= 0; i -= 1) {
    out[i] = Number(rem & 0xffffn);
    rem >>= 16n;
  }
  return out;
}

export function ipv6Summary(input) {
  const parsed = parseIpv6(input);
  const p = parsed.prefix ?? 64;
  const mask = p === 0 ? 0n : (((1n << BigInt(p)) - 1n) << BigInt(128 - p));
  const net = parsed.int & mask;
  const hostMask = (1n << BigInt(128 - p)) - 1n;
  const end = net | hostMask;
  return {
    compressed: compressIpv6(parsed.groups),
    expanded: expandIpv6(parsed.groups),
    prefix: p,
    network: compressIpv6(bigIntToIpv6Groups(net)),
    rangeStart: expandIpv6(bigIntToIpv6Groups(net)),
    rangeEnd: expandIpv6(bigIntToIpv6Groups(end)),
    addresses: (1n << BigInt(128 - p)).toString(),
  };
}

/* ---------- XML and HTML formatters ---------- */

export function formatXmlString(src, { indent = 2, minify = false } = {}) {
  const clean = String(src ?? '').replace(/>\s+</g, '><').trim();
  if (!clean) return '';
  if (minify) return clean.replace(/<!--[\s\S]*?-->/g, '').trim();
  const pad = ' '.repeat(indent);
  const parts = clean.replace(/(>)(<)(\/*)/g, '$1\n$2$3').split('\n');
  let depth = 0;
  return parts.map((node) => {
    let delta = 0;
    if (node.startsWith('<?') || node.startsWith('<!')) delta = 0;
    else if (/^<\/\S/.test(node)) { depth = Math.max(0, depth - 1); }
    else if (/^<[^\s?!>/][^>]*>$/.test(node) && !node.endsWith('/>') && !/<\/[^>]+>$/.test(node)) delta = 1;
    const line = `${pad.repeat(depth)}${node}`;
    depth += delta;
    return line;
  }).join('\n');
}

const HTML_VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const HTML_RAW = new Set(['pre', 'code', 'script', 'style', 'textarea']);

export function formatHtmlString(src, { indent = 2, minify = false } = {}) {
  const input = String(src ?? '').trim();
  if (!input) return '';
  if (minify) {
    return input
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  const pad = ' '.repeat(indent);
  const tokens = input.match(/<!--[\s\S]*?-->|<![^>]+>|<\/?[a-zA-Z0-9:-]+(?:\s[^>]*)?>|[^<]+/g) || [];
  let depth = 0;
  const out = [];
  let rawTag = '';
  for (const tok of tokens) {
    const trimmed = tok.trim();
    if (!trimmed) continue;
    if (rawTag) {
      out.push(`${pad.repeat(depth)}${tok.trimEnd()}`);
      if (new RegExp(`^</${rawTag}\\s*>`, 'i').test(trimmed)) {
        rawTag = '';
        depth = Math.max(0, depth - 1);
      }
      continue;
    }
    if (trimmed.startsWith('</')) {
      depth = Math.max(0, depth - 1);
      out.push(`${pad.repeat(depth)}${trimmed}`);
    } else if (trimmed.startsWith('<!') || trimmed.startsWith('<?')) {
      out.push(`${pad.repeat(depth)}${trimmed}`);
    } else if (trimmed.startsWith('<')) {
      const m = /^<([a-zA-Z0-9:-]+)/.exec(trimmed);
      const tag = m ? m[1].toLowerCase() : '';
      const selfClose = trimmed.endsWith('/>') || HTML_VOID.has(tag);
      out.push(`${pad.repeat(depth)}${trimmed}`);
      if (!selfClose && tag) {
        depth += 1;
        if (HTML_RAW.has(tag)) rawTag = tag;
      }
    } else {
      out.push(`${pad.repeat(depth)}${trimmed.replace(/\s+/g, ' ')}`);
    }
  }
  return out.join('\n');
}

/* ---------- ROT / Unicode escape / Hex / Binary codecs ---------- */

export function caesarCipher(text, shift = 13) {
  const k = ((shift % 26) + 26) % 26;
  return String(text ?? '').replace(/[A-Za-z]/g, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + k) % 26) + base);
  });
}

export function rot47(text) {
  return String(text ?? '').replace(/[!-~]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 33 + 47) % 94) + 33));
}

export function toUnicodeEscapes(text) {
  return [...String(text ?? '')].map((ch) => {
    const cp = ch.codePointAt(0);
    if (cp >= 0x20 && cp <= 0x7e) return ch;
    return cp <= 0xffff ? `\\u${cp.toString(16).padStart(4, '0')}` : `\\u{${cp.toString(16)}}`;
  }).join('');
}

export function fromUnicodeEscapes(text) {
  return String(text ?? '')
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

export const utf8ToHex = (text) => [...new TextEncoder().encode(String(text ?? ''))].map((b) => b.toString(16).padStart(2, '0')).join(' ');
export function hexToUtf8(hex) {
  const clean = String(hex ?? '').replace(/[^0-9a-fA-F]/g, '');
  if (clean.length % 2) throw new Error('Hex input needs an even number of nibbles.');
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return new TextDecoder().decode(bytes);
}

export const utf8ToBinary = (text) => [...new TextEncoder().encode(String(text ?? ''))].map((b) => b.toString(2).padStart(8, '0')).join(' ');
export function binaryToUtf8(bin) {
  const parts = String(bin ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.some((p) => !/^[01]{1,8}$/.test(p))) throw new Error('Binary input must contain 8-bit groups like 01001000.');
  return new TextDecoder().decode(new Uint8Array(parts.map((p) => parseInt(p, 2))));
}

/* ---------- CSP builder & linter ---------- */

export function parseCsp(header) {
  const directives = new Map();
  for (const part of String(header ?? '').split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [name, ...values] = trimmed.split(/\s+/);
    directives.set(name.toLowerCase(), values);
  }
  return directives;
}

export function auditCsp(directives) {
  const warnings = [];
  const get = (k) => directives.get(k) || [];
  if (!directives.has('default-src')) warnings.push('Missing default-src fallback directive.');
  if (!directives.has('object-src') || !get('object-src').includes("'none'")) warnings.push("Recommend setting object-src 'none' to block legacy plugins.");
  for (const [k, vals] of directives) {
    if (vals.includes("'unsafe-inline'") && (k === 'script-src' || k === 'default-src')) warnings.push(`${k} allows 'unsafe-inline', weakening XSS protection.`);
    if (vals.includes("'unsafe-eval'")) warnings.push(`${k} allows 'unsafe-eval'.`);
    if (vals.includes('*')) warnings.push(`${k} uses wildcard '*', allowing any origin.`);
  }
  return warnings;
}
