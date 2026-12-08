// A small syntax highlighter that returns coloured spans per line, used by the code screenshot
// tool. It covers the common shapes of each language and is honest about being approximate:
// regex literals in JavaScript and template interpolation are not split further.

export const LANGUAGES = [
  ['js', 'JavaScript'],
  ['ts', 'TypeScript'],
  ['html', 'HTML'],
  ['css', 'CSS'],
  ['json', 'JSON'],
  ['python', 'Python'],
  ['sql', 'SQL'],
  ['shell', 'Shell'],
  ['plain', 'Plain text'],
];

export const THEMES = [
  {
    id: 'midnight', name: 'Midnight',
    bg: '#0d1117', fg: '#c9d1d9', gutter: '#484f58', chrome: '#161b22', chromeText: '#8b949e', border: '#30363d',
    key: '#ff7b72', str: '#a5d6ff', num: '#79c0ff', com: '#8b949e', fn: '#d2a8ff', tag: '#7ee787',
    attr: '#ffa657', prop: '#79c0ff', type: '#ffa657', plain: '#c9d1d9',
  },
  {
    id: 'paper', name: 'Paper',
    bg: '#ffffff', fg: '#1f2328', gutter: '#afb8c1', chrome: '#f6f8fa', chromeText: '#57606a', border: '#d0d7de',
    key: '#cf222e', str: '#0a3069', num: '#0550ae', com: '#6e7781', fn: '#8250df', tag: '#116329',
    attr: '#953800', prop: '#0550ae', type: '#953800', plain: '#1f2328',
  },
  {
    id: 'graphite', name: 'Graphite',
    bg: '#181818', fg: '#e4e4e4', gutter: '#5c5c5c', chrome: '#232323', chromeText: '#a3a3a3', border: '#333333',
    key: '#f0f0f0', str: '#bdbdbd', num: '#d6d6d6', com: '#767676', fn: '#ffffff', tag: '#e8e8e8',
    attr: '#c4c4c4', prop: '#d0d0d0', type: '#cccccc', plain: '#e4e4e4',
  },
  {
    id: 'sand', name: 'Sand',
    bg: '#fdf6e3', fg: '#586e75', gutter: '#b5ad96', chrome: '#f5efdc', chromeText: '#8b846f', border: '#e4ddc8',
    key: '#859900', str: '#2aa198', num: '#d33682', com: '#93a1a1', fn: '#268bd2', tag: '#b58900',
    attr: '#cb4b16', prop: '#268bd2', type: '#b58900', plain: '#586e75',
  },
];

const JS_KEYWORDS = new Set('const let var function return if else for while do switch case default break continue new class extends super import export from as default async await try catch finally throw typeof instanceof in of null undefined true false this void delete yield static get set'.split(' '));
const PY_KEYWORDS = new Set('def class return if elif else for while break continue import from as pass raise try except finally with lambda None True False and or not in is global nonlocal assert yield async await del print'.split(' '));
const SQL_KEYWORDS = new Set('select from where insert into values update set delete create table alter drop join left right inner outer full cross on group by order having limit offset as and or not null is in like between distinct union all case when then else end primary key foreign references default index exists asc desc count sum avg min max'.split(' '));
const SHELL_KEYWORDS = new Set('if then else elif fi for do done while until case esac function return export local readonly declare set unset exit source alias echo cd pwd'.split(' '));

const rule = (cls, source) => ({ cls, re: new RegExp(source, 'g') });

function scanRule(code, rules) {
  const combined = new RegExp(rules.map((item) => `(${item.re.source})`).join('|'), 'g');
  const out = [];
  let last = 0;
  for (const match of code.matchAll(combined)) {
    if (match.index > last) out.push({ text: code.slice(last, match.index), cls: 'plain' });
    const index = match.slice(1).findIndex((part) => part !== undefined);
    out.push({ text: match[0], cls: rules[index]?.cls ?? 'plain' });
    last = match.index + match[0].length;
  }
  if (last < code.length) out.push({ text: code.slice(last), cls: 'plain' });
  return out;
}

function scanJs(code, keywords) {
  const pattern = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)|(\b\d[\w.]*\b)|([A-Za-z_$][\w$]*)|([^\sA-Za-z0-9_$]+)/g;
  const out = [];
  let last = 0;
  for (const match of code.matchAll(pattern)) {
    if (match.index > last) out.push({ text: code.slice(last, match.index), cls: 'plain' });
    const [whole, comment, string, number, word] = match;
    if (comment) out.push({ text: whole, cls: 'com' });
    else if (string) out.push({ text: whole, cls: 'str' });
    else if (number) out.push({ text: whole, cls: 'num' });
    else if (word) {
      const after = code.slice(match.index + whole.length);
      let cls = 'plain';
      if (keywords.has(word)) cls = 'kw';
      else if (/^\s*\(/.test(after)) cls = 'fn';
      else if (/^[A-Z]/.test(word) && word.length > 1) cls = 'type';
      out.push({ text: whole, cls });
    } else {
      out.push({ text: whole, cls: 'plain' });
    }
    last = match.index + whole.length;
  }
  if (last < code.length) out.push({ text: code.slice(last), cls: 'plain' });
  return out;
}

function scanPython(code) {
  const pattern = /(#[^\n]*)|('''[\s\S]*?'''|"""[\s\S]*?""")|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")|(\b\d[\w.]*\b)|([A-Za-z_]\w*)|([^\sA-Za-z0-9_]+)/g;
  const out = [];
  let last = 0;
  let previousKeyword = null;
  for (const match of code.matchAll(pattern)) {
    if (match.index > last) out.push({ text: code.slice(last, match.index), cls: 'plain' });
    const [whole, comment, triple, string, number, word] = match;
    if (comment) out.push({ text: whole, cls: 'com' });
    else if (triple || string) out.push({ text: whole, cls: 'str' });
    else if (number) out.push({ text: whole, cls: 'num' });
    else if (word) {
      let cls = 'plain';
      if (PY_KEYWORDS.has(word)) cls = 'kw';
      else if (previousKeyword === 'def') cls = 'fn';
      else if (previousKeyword === 'class') cls = 'type';
      else if (/^\s*\(/.test(code.slice(match.index + whole.length)) && !/^\s*$/.test(word)) cls = 'fn';
      out.push({ text: whole, cls });
      previousKeyword = PY_KEYWORDS.has(word) ? word : null;
    } else {
      out.push({ text: whole, cls: 'plain' });
    }
    last = match.index + whole.length;
  }
  if (last < code.length) out.push({ text: code.slice(last), cls: 'plain' });
  return out;
}

function scanJson(code) {
  const pattern = /("(?:\\.|[^"\\])*")(\s*:)?|(\b-?\d[\d.eE+-]*\b)|(\btrue\b|\bfalse\b|\bnull\b)|([{}[\],:])/g;
  const out = [];
  let last = 0;
  for (const match of code.matchAll(pattern)) {
    if (match.index > last) out.push({ text: code.slice(last, match.index), cls: 'plain' });
    const [whole, string, colon, number, literal] = match;
    if (string) {
      out.push({ text: string, cls: colon ? 'attr' : 'str' });
      if (colon) out.push({ text: colon, cls: 'plain' });
    } else if (number) out.push({ text: whole, cls: 'num' });
    else if (literal) out.push({ text: whole, cls: 'kw' });
    else out.push({ text: whole, cls: 'plain' });
    last = match.index + whole.length;
  }
  if (last < code.length) out.push({ text: code.slice(last), cls: 'plain' });
  return out;
}

function scanHtml(code) {
  const pattern = /(<!--[\s\S]*?-->)|(<\/?)([\w:-]+)|(\/?>)|([\w:-]+)(?=\s*=)|(=)|("[^"]*"|'[^']*')|(&[#\w]+;)/g;
  const out = [];
  let last = 0;
  for (const match of code.matchAll(pattern)) {
    if (match.index > last) out.push({ text: code.slice(last, match.index), cls: 'plain' });
    const [whole, comment, open, tag, close, attrName, equals, value, entity] = match;
    if (comment) out.push({ text: whole, cls: 'com' });
    else if (open) {
      out.push({ text: open, cls: tag.toLowerCase() === 'script' || tag.toLowerCase() === 'style' ? 'kw' : 'tag' });
      out.push({ text: tag, cls: tag.toLowerCase() === 'script' || tag.toLowerCase() === 'style' ? 'kw' : 'tag' });
    } else if (close) out.push({ text: whole, cls: 'tag' });
    else if (attrName) out.push({ text: whole, cls: 'attr' });
    else if (equals) out.push({ text: whole, cls: 'plain' });
    else if (value) out.push({ text: whole, cls: 'str' });
    else if (entity) out.push({ text: whole, cls: 'num' });
    last = match.index + whole.length;
  }
  if (last < code.length) out.push({ text: code.slice(last), cls: 'plain' });
  return out;
}

function scanCss(code) {
  const pattern = /(\/\*[\s\S]*?\*\/)|("[^"]*"|'[^']*')|(@[\w-]+)|(#[0-9a-fA-F]{3,8}\b)|(-?\d*\.?\d+(?:[a-z%]+)?)|([\w-]+)(?=\s*:)|([{}();:,])/g;
  const out = [];
  let last = 0;
  for (const match of code.matchAll(pattern)) {
    if (match.index > last) out.push({ text: code.slice(last, match.index), cls: 'plain' });
    const [whole, comment, string, atRule, color, number, property] = match;
    if (comment) out.push({ text: whole, cls: 'com' });
    else if (string) out.push({ text: whole, cls: 'str' });
    else if (atRule) out.push({ text: whole, cls: 'kw' });
    else if (color) out.push({ text: whole, cls: 'num' });
    else if (number) out.push({ text: whole, cls: 'num' });
    else if (property) out.push({ text: whole, cls: 'prop' });
    else out.push({ text: whole, cls: 'plain' });
    last = match.index + whole.length;
  }
  if (last < code.length) out.push({ text: code.slice(last), cls: 'plain' });
  return out;
}

function scanSql(code) {
  const pattern = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:''|\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w$]*)|([^\sA-Za-z0-9_]+)/g;
  const out = [];
  let last = 0;
  for (const match of code.matchAll(pattern)) {
    if (match.index > last) out.push({ text: code.slice(last, match.index), cls: 'plain' });
    const [whole, comment, string, number, word] = match;
    if (comment) out.push({ text: whole, cls: 'com' });
    else if (string) out.push({ text: whole, cls: 'str' });
    else if (number) out.push({ text: whole, cls: 'num' });
    else if (word) out.push({ text: whole, cls: SQL_KEYWORDS.has(word.toLowerCase()) ? 'kw' : 'plain' });
    else out.push({ text: whole, cls: 'plain' });
    last = match.index + whole.length;
  }
  if (last < code.length) out.push({ text: code.slice(last), cls: 'plain' });
  return out;
}

function scanShell(code) {
  const pattern = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\$\{[^}]*\}|\$[\w@#?]+)|(\b\d+\b)|([A-Za-z_][\w-]*)/g;
  const out = [];
  let last = 0;
  let lineStart = true;
  for (const match of code.matchAll(pattern)) {
    if (match.index > last) {
      const gap = code.slice(last, match.index);
      out.push({ text: gap, cls: 'plain' });
      if (gap.includes('\n')) lineStart = true;
    }
    const [whole, comment, string, variable, number, word] = match;
    if (comment) out.push({ text: whole, cls: 'com' });
    else if (string) out.push({ text: whole, cls: 'str' });
    else if (variable) out.push({ text: whole, cls: 'num' });
    else if (number) out.push({ text: whole, cls: 'num' });
    else if (word) {
      let cls = 'plain';
      if (SHELL_KEYWORDS.has(word)) cls = 'kw';
      else if (lineStart) cls = 'fn';
      out.push({ text: whole, cls });
      lineStart = false;
    }
    lineStart = lineStart || Boolean(comment);
    last = match.index + whole.length;
  }
  if (last < code.length) out.push({ text: code.slice(last), cls: 'plain' });
  return out;
}

const SCANNERS = {
  js: (code) => scanJs(code, JS_KEYWORDS),
  ts: (code) => scanJs(code, JS_KEYWORDS),
  python: scanPython,
  json: scanJson,
  html: scanHtml,
  css: scanCss,
  sql: scanSql,
  shell: scanShell,
  plain: (code) => (code ? [{ text: code, cls: 'plain' }] : []),
};

/** Returns the code as an array of lines, each an array of { text, cls } spans. */
export function highlight(code, language = 'plain') {
  const scanner = SCANNERS[language] ?? SCANNERS.plain;
  const spans = scanner(String(code ?? '').replace(/\r\n?/g, '\n'));
  const lines = [[]];
  for (const span of spans) {
    const pieces = span.text.split('\n');
    pieces.forEach((piece, index) => {
      if (index > 0) lines.push([]);
      if (piece) lines[lines.length - 1].push({ text: piece, cls: span.cls });
    });
  }
  return lines;
}
