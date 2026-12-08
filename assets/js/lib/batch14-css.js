// CSS tokenizing, formatting and minifying. Pure functions: no DOM, usable in Node.
// The minifier only touches whitespace, comments and the last semicolon; it never rewrites
// selectors or values, so what it returns means exactly what the input meant.

const FUNCTION_WORDS = new Set([
  'url', 'calc', 'var', 'env', 'min', 'max', 'clamp', 'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch',
  'oklab', 'oklch', 'color', 'color-mix', 'linear-gradient', 'radial-gradient', 'conic-gradient',
  'repeating-linear-gradient', 'repeating-radial-gradient', 'repeating-conic-gradient', 'minmax',
  'repeat', 'fit-content', 'translate', 'translatex', 'translatey', 'translate3d', 'rotate', 'scale',
  'matrix', 'matrix3d', 'cubic-bezier', 'steps', 'attr', 'counter', 'counters', 'format', 'local',
  'image-set', 'cross-fade', 'element', 'not', 'is', 'where', 'has', 'nth-child', 'nth-of-type',
  'nth-last-child', 'lang', 'dir', 'supports', 'selector', 'blur', 'brightness', 'contrast',
]);

const WORD_STOP = new Set(['{', '}', ';', ':', '(', ')', ',', '"', "'"]);

/** Splits CSS into tokens: ws, comment, string, punct and word. */
export function tokenizeCss(css) {
  const src = String(css ?? '');
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    const char = src[i];

    if (/\s/.test(char)) {
      let end = i;
      while (end < src.length && /\s/.test(src[end])) end += 1;
      tokens.push({ type: 'ws', value: src.slice(i, end) });
      i = end;
    } else if (char === '/' && src[i + 1] === '*') {
      const close = src.indexOf('*/', i + 2);
      const end = close < 0 ? src.length : close + 2;
      tokens.push({ type: 'comment', value: src.slice(i, end), closed: close >= 0 });
      i = end;
    } else if (char === '"' || char === "'") {
      let end = i + 1;
      while (end < src.length) {
        if (src[end] === '\\') end += 2;
        else if (src[end] === char) { end += 1; break; }
        else end += 1;
      }
      tokens.push({ type: 'string', value: src.slice(i, Math.min(end, src.length)) });
      i = Math.min(end, src.length);
    } else if ('{};:(),'.includes(char)) {
      tokens.push({ type: 'punct', value: char });
      i += 1;
    } else {
      let end = i;
      while (end < src.length && !/\s/.test(src[end]) && !WORD_STOP.has(src[end])) {
        if (src[end] === '/' && src[end + 1] === '*') break;
        end += 1;
      }
      if (end === i) {
        // A lone character that would otherwise stop the loop, such as "/" before "/*".
        tokens.push({ type: 'word', value: src[i] });
        i += 1;
      } else {
        tokens.push({ type: 'word', value: src.slice(i, end) });
        i = end;
      }
    }
  }
  return tokens;
}

/** Joins tokens back into one line, collapsing whitespace and tidying brackets. */
function joinTokens(tokens) {
  let out = '';
  let space = false;
  for (const token of tokens) {
    if (!token) continue;
    if (token.type === 'ws') { space = true; continue; }
    if (out && space) {
      const last = out[out.length - 1];
      const tightBefore = token.type === 'punct' && ',)'.includes(token.value);
      if (!tightBefore && last !== '(') out += ' ';
    }
    out += token.value;
    space = false;
  }
  return out.trim();
}

const isColon = (token) => token.type === 'punct' && token.value === ':';

function findTopLevelColon(tokens) {
  let depth = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.type === 'punct' && token.value === '(') depth += 1;
    else if (token.type === 'punct' && token.value === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && isColon(token)) return i;
  }
  return -1;
}

function renderDeclaration(tokens) {
  const index = findTopLevelColon(tokens);
  if (index > 0) {
    const property = joinTokens(tokens.slice(0, index));
    const value = joinTokens(tokens.slice(index + 1));
    return value ? `${property}: ${value};` : `${property}:;`;
  }
  return `${joinTokens(tokens)};`;
}

function splitTopLevel(tokens, mark) {
  const groups = [];
  let current = [];
  let depth = 0;
  for (const token of tokens) {
    if (token.type === 'punct' && token.value === '(') depth += 1;
    if (token.type === 'punct' && token.value === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && token.type === 'punct' && token.value === mark) {
      groups.push(current);
      current = [];
    } else {
      current.push(token);
    }
  }
  groups.push(current);
  return groups.filter((group) => joinTokens(group).length > 0);
}

/**
 * Formats CSS with one declaration per line and indented blocks.
 * `indent` is a number of spaces or a string such as '\t'.
 */
export function formatCss(input, { indent = 2, keepComments = true, selectorLines = true } = {}) {
  const unit = typeof indent === 'number' ? ' '.repeat(Math.max(0, indent)) : String(indent);
  const lines = [];
  let depth = 0;
  let buffer = [];
  const pad = (level) => unit.repeat(Math.max(0, level));
  const pushLine = (text, level = depth) => lines.push(pad(level) + text);

  const flushStatement = () => {
    if (!buffer.length) return;
    if (depth > 0) pushLine(renderDeclaration(buffer));
    else pushLine(`${joinTokens(buffer)};`);
    buffer = [];
  };

  for (const token of tokenizeCss(input)) {
    if (token.type === 'ws') {
      if (buffer.length) buffer.push(token);
      continue;
    }
    if (token.type === 'comment') {
      if (!keepComments) continue;
      const text = token.value.trim();
      if (buffer.length) {
        buffer.push({ type: 'ws', value: ' ' }, { type: 'comment', value: text });
      } else {
        pushLine(text);
      }
      continue;
    }
    if (token.type === 'punct' && token.value === '{') {
      const atRule = joinTokens(buffer).startsWith('@');
      const groups = selectorLines && !atRule ? splitTopLevel(buffer, ',') : [buffer];
      const texts = groups.map(joinTokens).filter(Boolean);
      if (!texts.length) pushLine('{');
      else if (texts.length === 1) pushLine(`${texts[0]} {`);
      else texts.forEach((text, index) => pushLine(index === texts.length - 1 ? `${text} {` : `${text},`));
      buffer = [];
      depth += 1;
      continue;
    }
    if (token.type === 'punct' && token.value === '}') {
      if (buffer.length) flushStatement();
      depth = Math.max(0, depth - 1);
      pushLine('}');
      buffer = [];
      continue;
    }
    if (token.type === 'punct' && token.value === ';') {
      if (buffer.length) flushStatement();
      continue;
    }
    buffer.push(token);
  }
  if (buffer.length) flushStatement();

  const spaced = [];
  lines.forEach((line, index) => {
    spaced.push(line);
    // A blank line after a top-level block keeps long stylesheets readable.
    if (line === '}' && lines[index + 1] !== undefined && lines[index + 1] !== '}') spaced.push('');
  });

  return spaced.length ? `${spaced.join('\n').replace(/\n+$/, '')}\n` : '';
}

const isWordLike = (token) => token.type === 'word' || token.type === 'string' || token.type === 'comment';

function needsSpace(previous, next) {
  if (!previous || !next) return false;
  if (previous.type === 'comment' || next.type === 'comment') return true;
  if (previous.value === '-' || previous.value === '+' || next.value === '-' || next.value === '+') return true;
  if (previous.value === ')' && (isWordLike(next) || next.value === '(')) return true;
  if (isWordLike(previous)) {
    if (isWordLike(next)) return true;
    if (next.value === '(') return !FUNCTION_WORDS.has(previous.value.toLowerCase());
  }
  return false;
}

/**
 * Removes comments (except /*! ones when keepComments is on), collapses whitespace and drops the
 * last semicolon in each block. Selectors and values are left as written.
 */
export function minifyCss(input, { keepComments = false } = {}) {
  const kept = [];
  let pendingSpace = false;

  for (const token of tokenizeCss(input)) {
    if (token.type === 'ws') { pendingSpace = true; continue; }
    if (token.type === 'comment') {
      if (keepComments && token.value.startsWith('/*!')) {
        kept.push({ type: 'comment', value: token.value.trim(), space: pendingSpace });
        pendingSpace = false;
      } else {
        pendingSpace = true;
      }
      continue;
    }
    kept.push({ ...token, space: pendingSpace });
    pendingSpace = false;
  }

  let out = '';
  for (let i = 0; i < kept.length; i += 1) {
    const token = kept[i];
    if (i > 0 && token.space && needsSpace(kept[i - 1], token)) out += ' ';
    out += token.value;
  }
  return out
    .replace(/;+}/g, '}')
    .replace(/^\s+|\s+$/g, '')
    .replace(/;$/, '');
}

/** Rules, declarations, comments and bytes, for a summary line. */
export function summarizeCss(input) {
  const tokens = tokenizeCss(input);
  let rules = 0;
  let declarations = 0;
  let comments = 0;
  let depth = 0;
  for (const token of tokens) {
    if (token.type === 'comment') comments += 1;
    if (token.type === 'punct' && token.value === '{') { rules += 1; depth += 1; }
    if (token.type === 'punct' && token.value === '}') depth = Math.max(0, depth - 1);
    if (token.type === 'punct' && token.value === ';' && depth > 0) declarations += 1;
  }
  return { rules, declarations, comments, bytes: new TextEncoder().encode(String(input)).length };
}

/** A small, readable example used by both CSS tools. */
export const CSS_SAMPLE = `/* Card used on the settings page */
.card{max-width:42rem;margin:0 auto;padding:1.5rem;border:1px solid #e5e5e5;border-radius:10px}
.card>h2{font-size:1.125rem;letter-spacing:-0.01em;margin:0 0 .75rem}
.card p{color:#525252;line-height:1.6}
@media (min-width: 768px) {
  .card{padding:2rem}
  .card>h2{font-size:1.375rem}
}
`;
