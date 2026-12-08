// Pure XML parser/serializer (zero DOMParser dependency) and structural JSON diff.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    }
    return ENTITIES[body] ?? full;
  });
}

function encodeXmlText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function encodeXmlAttr(value) {
  return encodeXmlText(value)
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function xmlToJson(xml, { indent = 2 } = {}) {
  const src = String(xml ?? '').replace(/^\ufeff/, '').trim();
  if (!src) throw new Error('Paste XML input to convert.');
  let i = 0;

  const skipWs = () => {
    while (i < src.length && /\s/.test(src[i])) i += 1;
  };
  const fail = (msg) => {
    const before = src.slice(0, i);
    const lines = before.split('\n');
    throw new Error(`${msg} (line ${lines.length}, column ${lines.at(-1).length + 1}).`);
  };

  const skipMisc = () => {
    while (i < src.length) {
      skipWs();
      if (src.startsWith('<!--', i)) {
        const end = src.indexOf('-->', i + 4);
        if (end < 0) fail('Unterminated XML comment');
        i = end + 3;
      } else if (src.startsWith('<?', i)) {
        const end = src.indexOf('?>', i + 2);
        if (end < 0) fail('Unterminated processing instruction');
        i = end + 2;
      } else if (src.startsWith('<!DOCTYPE', i)) {
        const end = src.indexOf('>', i + 9);
        if (end < 0) fail('Unterminated DOCTYPE declaration');
        i = end + 1;
      } else break;
    }
  };

  const readName = () => {
    const start = i;
    while (i < src.length && /[A-Za-z0-9_.:-]/.test(src[i])) i += 1;
    if (i === start) fail('Expected XML tag or attribute name');
    return src.slice(start, i);
  };

  function parseElement() {
    if (src[i] !== '<') fail('Expected "<"');
    i += 1;
    const tag = readName();
    const attrs = {};
    while (i < src.length) {
      skipWs();
      if (src.startsWith('/>', i)) {
        i += 2;
        return { tag, value: Object.keys(attrs).length ? { '@attributes': attrs } : null };
      }
      if (src[i] === '>') {
        i += 1;
        break;
      }
      const attrName = readName();
      skipWs();
      if (src[i] !== '=') fail(`Expected "=" after attribute "${attrName}"`);
      i += 1;
      skipWs();
      const quote = src[i];
      if (quote !== '"' && quote !== "'") fail(`Expected quote for attribute "${attrName}"`);
      i += 1;
      const close = src.indexOf(quote, i);
      if (close < 0) fail(`Unterminated attribute value for "${attrName}"`);
      attrs[attrName] = decodeEntities(src.slice(i, close));
      i = close + 1;
    }

    const children = [];
    let textBuf = '';
    while (i < src.length) {
      if (src.startsWith(`</${tag}`, i)) {
        i += 2 + tag.length;
        skipWs();
        if (src[i] !== '>') fail(`Expected ">" to close </${tag}>`);
        i += 1;
        const cleanText = textBuf.trim();
        if (!children.length) {
          if (Object.keys(attrs).length) {
            return { tag, value: cleanText ? { '@attributes': attrs, '#text': cleanText } : { '@attributes': attrs } };
          }
          return { tag, value: cleanText };
        }
        const obj = Object.keys(attrs).length ? { '@attributes': attrs } : {};
        if (cleanText) obj['#text'] = cleanText;
        for (const child of children) {
          if (Object.prototype.hasOwnProperty.call(obj, child.tag)) {
            if (!Array.isArray(obj[child.tag])) obj[child.tag] = [obj[child.tag]];
            obj[child.tag].push(child.value);
          } else {
            obj[child.tag] = child.value;
          }
        }
        return { tag, value: obj };
      }
      if (src.startsWith('</', i)) fail(`Mismatched closing tag inside <${tag}>`);
      if (src.startsWith('<!--', i)) {
        const end = src.indexOf('-->', i + 4);
        if (end < 0) fail('Unterminated XML comment');
        i = end + 3;
      } else if (src.startsWith('<![CDATA[', i)) {
        const end = src.indexOf(']]>', i + 9);
        if (end < 0) fail('Unterminated CDATA section');
        textBuf += src.slice(i + 9, end);
        i = end + 3;
      } else if (src.startsWith('<?', i)) {
        const end = src.indexOf('?>', i + 2);
        if (end < 0) fail('Unterminated processing instruction');
        i = end + 2;
      } else if (src[i] === '<') {
        children.push(parseElement());
      } else {
        const nextLt = src.indexOf('<', i);
        const end = nextLt < 0 ? src.length : nextLt;
        textBuf += decodeEntities(src.slice(i, end));
        i = end;
      }
    }
    fail(`Unclosed <${tag}> element`);
  }

  skipMisc();
  if (i >= src.length || src[i] !== '<') fail('Expected root XML element');
  const root = parseElement();
  skipMisc();
  if (i < src.length) fail('Unexpected trailing content after root XML element');
  const out = { [root.tag]: root.value };
  return indent ? JSON.stringify(out, null, indent) : JSON.stringify(out);
}

const sanitizeTag = (name) => {
  const cleaned = String(name || 'item').replace(/[^A-Za-z0-9_.:-]/g, '_');
  return /^[A-Za-z_:]/.test(cleaned) ? cleaned : `n_${cleaned}`;
};

function renderXmlNode(tag, value, depth, indent) {
  const pad = indent ? ' '.repeat(depth * indent) : '';
  const nl = indent ? '\n' : '';
  const name = sanitizeTag(tag);

  if (value === null || value === undefined || value === '') return `${pad}<${name}/>`;
  if (typeof value !== 'object') return `${pad}<${name}>${encodeXmlText(value)}</${name}>`;
  if (Array.isArray(value)) {
    return value.map((item) => renderXmlNode(name, item, depth, indent)).join(nl);
  }

  const attrs = value['@attributes'] && typeof value['@attributes'] === 'object'
    ? Object.entries(value['@attributes']).map(([k, v]) => ` ${sanitizeTag(k)}="${encodeXmlAttr(v)}"`).join('')
    : '';
  const keys = Object.keys(value).filter((k) => k !== '@attributes' && k !== '#text');
  const textVal = value['#text'];

  if (!keys.length && (textVal === undefined || textVal === '')) {
    return `${pad}<${name}${attrs}/>`;
  }
  if (!keys.length) {
    return `${pad}<${name}${attrs}>${encodeXmlText(textVal)}</${name}>`;
  }

  const inner = [];
  if (textVal !== undefined && textVal !== '') inner.push(`${pad}${indent ? ' '.repeat(indent) : ''}${encodeXmlText(textVal)}`);
  for (const k of keys) inner.push(renderXmlNode(k, value[k], depth + 1, indent));
  return `${pad}<${name}${attrs}>${nl}${inner.join(nl)}${nl}${pad}</${name}>`;
}

export function jsonToXml(input, { rootName = 'root', indent = 2, declaration = true } = {}) {
  const parsed = typeof input === 'string' ? JSON.parse(input) : input;
  const header = declaration ? '<?xml version="1.0" encoding="UTF-8"?>\n' : '';
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const keys = Object.keys(parsed).filter((k) => k !== '@attributes' && k !== '#text');
    if (keys.length === 1 && !('@attributes' in parsed)) {
      return header + renderXmlNode(keys[0], parsed[keys[0]], 0, indent);
    }
  }
  return header + renderXmlNode(rootName, parsed, 0, indent);
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const formatJsonPath = (base, key) => (typeof key === 'number' ? `${base}[${key}]` : base ? `${base}.${key}` : String(key));

export function jsonDiff(left, right) {
  const entries = [];
  function walk(a, b, path) {
    if (Object.is(a, b)) return;
    if (Array.isArray(a) && Array.isArray(b)) {
      const len = Math.max(a.length, b.length);
      for (let i = 0; i < len; i += 1) {
        const p = formatJsonPath(path, i);
        if (i >= a.length) entries.push({ path: p, type: 'add', left: undefined, right: b[i] });
        else if (i >= b.length) entries.push({ path: p, type: 'remove', left: a[i], right: undefined });
        else walk(a[i], b[i], p);
      }
      return;
    }
    if (isPlainObject(a) && isPlainObject(b)) {
      const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const key of keys) {
        const p = formatJsonPath(path, key);
        const inA = Object.prototype.hasOwnProperty.call(a, key);
        const inB = Object.prototype.hasOwnProperty.call(b, key);
        if (!inA) entries.push({ path: p, type: 'add', left: undefined, right: b[key] });
        else if (!inB) entries.push({ path: p, type: 'remove', left: a[key], right: undefined });
        else walk(a[key], b[key], p);
      }
      return;
    }
    entries.push({ path: path || '$', type: 'change', left: a, right: b });
  }
  walk(left, right, '');
  const summary = {
    added: entries.filter((e) => e.type === 'add').length,
    removed: entries.filter((e) => e.type === 'remove').length,
    changed: entries.filter((e) => e.type === 'change').length,
    total: entries.length,
  };
  return { entries, summary };
}
