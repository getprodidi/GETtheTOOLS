// Helpers for the text tools in this batch: the shared input cap, the Unicode alphabets used by the
// style tools, three case conversions, pattern finders and duplicate word analysis. Pure functions,
// no DOM, so they can also be imported in Node.

import { splitWords } from './text.js';

export const TEXT_LIMIT = 700;

/** Code points, not UTF-16 units, so an emoji counts as one character. */
export const characterCount = (text) => [...String(text ?? '')].length;

/** A sentence for the screen when the text is too long, or an empty string when it fits. */
export function limitProblem(text) {
  const count = characterCount(text);
  if (count <= TEXT_LIMIT) return '';
  const shown = count.toLocaleString('en-US');
  return `This tool handles up to ${TEXT_LIMIT} characters at a time. The text is ${shown} characters long, so shorten it or paste it in parts.`;
}

/* ---------- Unicode alphabets ---------- */

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';

function alphabet({ upper, lower, digit, extra = {} }) {
  const map = Object.create(null);
  const fill = (letters, start) => {
    [...letters].forEach((letter, index) => {
      map[letter] = String.fromCodePoint(start + index);
    });
  };
  if (upper) fill(UPPER, upper);
  if (lower) fill(LOWER, lower);
  if (digit) fill(DIGITS, digit);
  for (const [letter, code] of Object.entries(extra)) map[letter] = String.fromCodePoint(code);
  return map;
}

// Circled digits start at 1, and zero sits apart from them in the same block.
const circled = alphabet({ upper: 0x24b6, lower: 0x24d0 });
circled['0'] = String.fromCodePoint(0x24ea);
for (let digit = 1; digit <= 9; digit += 1) circled[String(digit)] = String.fromCodePoint(0x2460 + digit - 1);

// Script and fraktur have holes: the missing letters live in the Letterlike Symbols block.
export const ALPHABETS = {
  boldSerif: alphabet({ upper: 0x1d400, lower: 0x1d41a, digit: 0x1d7ce }),
  boldSans: alphabet({ upper: 0x1d5d4, lower: 0x1d5ee, digit: 0x1d7ec }),
  boldItalic: alphabet({ upper: 0x1d468, lower: 0x1d482 }),
  boldFraktur: alphabet({ upper: 0x1d56c, lower: 0x1d586 }),
  script: alphabet({
    upper: 0x1d49c,
    lower: 0x1d4b6,
    extra: {
      B: 0x212c, E: 0x2130, F: 0x2131, H: 0x210b, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211b,
      e: 0x212f, g: 0x210a, o: 0x2134,
    },
  }),
  boldScript: alphabet({ upper: 0x1d4d0, lower: 0x1d4ea }),
  sansItalic: alphabet({ upper: 0x1d608, lower: 0x1d622 }),
  circled,
  filledCircled: alphabet({ upper: 0x1f150 }),
  squared: alphabet({ upper: 0x1f130 }),
  filledSquared: alphabet({ upper: 0x1f170 }),
};

export function applyAlphabet(text, name) {
  const map = ALPHABETS[name];
  if (!map) throw new Error(`Unknown alphabet "${name}".`);
  let out = '';
  for (const char of String(text ?? '')) out += map[char] ?? char;
  return out;
}

/* ---------- Case conversions ---------- */

/** A later word keeps its capitals only when it is already all caps and the option is on. */
export function toCamelCase(text, { keepAcronyms = false } = {}) {
  return splitWords(text).map((word, index) => {
    if (index === 0) return word.toLowerCase();
    if (keepAcronyms && characterCount(word) > 1 && word === word.toUpperCase()) return word;
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }).join('');
}

export function toConstantCase(text) {
  return splitWords(text).map((word) => word.toUpperCase()).join('_');
}

export function toDotCase(text) {
  return splitWords(text).map((word) => word.toLowerCase()).join('.');
}

/* ---------- Pattern finders ---------- */

const EMAIL = /[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const MENTION = /@[A-Za-z0-9_][A-Za-z0-9_.]*/g;
const NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;
const PHONE = /\+?\(?\d[\d \t().-]{5,}\d/g;
const URL_HTTP = /\b(?:https?:\/\/)[^\s<>"'`]+/gi;
const URL_WWW = /\b(?:(?:https?:\/\/)|(?:www\.)|(?:mailto:))[^\s<>"'`]+/gi;

const isWordChar = (char) => /[\p{L}\p{N}]/u.test(char ?? '');

function findEmails(text) {
  const found = [];
  for (const match of text.matchAll(EMAIL)) {
    const value = match[0];
    const at = value.lastIndexOf('@');
    const local = value.slice(0, at).replace(/^\.+/, '').replace(/\.+$/, '');
    if (local) found.push(`${local}@${value.slice(at + 1)}`);
  }
  return found;
}

function findMentions(text) {
  const found = [];
  for (const match of text.matchAll(MENTION)) {
    const before = text[match.index - 1] ?? '';
    if (/[\p{L}\p{N}_@]/u.test(before)) continue;
    const value = match[0].replace(/\.+$/, '');
    if (value.length > 1) found.push(value);
  }
  return found;
}

function findNumbers(text) {
  const found = [];
  for (const match of text.matchAll(NUMBER)) {
    // A dot in front belongs to a decimal or a version, not to a new number.
    if (text[match.index - 1] === '.') continue;
    if (isWordChar(text[match.index - 1])) continue;
    const sign = text[match.index - 1];
    const signed = (sign === '-' || sign === '+') && !isWordChar(text[match.index - 2]);
    found.push(signed ? sign + match[0] : match[0]);
  }
  return found;
}

function findPhones(text, { minDigits = 7 } = {}) {
  const minimum = Math.max(4, Math.min(15, Number(minDigits) || 7));
  const found = [];
  for (const match of text.matchAll(PHONE)) {
    if (isWordChar(text[match.index - 1])) continue;
    const value = match[0].replace(/\s+/g, ' ').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) continue;
    const digits = value.replace(/\D/g, '');
    if (digits.length < minimum || digits.length > 15) continue;
    found.push(value);
  }
  return found;
}

/** Drops sentence punctuation and closing brackets that do not belong to the link. */
function trimUrl(value) {
  let url = value.replace(/[.,;:!?'"”’]+$/u, '');
  const pairs = [['(', ')'], ['[', ']'], ['{', '}']];
  let trimmed = true;
  while (trimmed && url) {
    trimmed = false;
    for (const [open, close] of pairs) {
      if (!url.endsWith(close)) continue;
      const opens = [...url].filter((char) => char === open).length;
      const closes = [...url].filter((char) => char === close).length;
      if (closes > opens) {
        url = url.slice(0, -1);
        trimmed = true;
      }
    }
  }
  return url;
}

function findUrls(text, { includeWww = true } = {}) {
  const pattern = includeWww ? URL_WWW : URL_HTTP;
  const found = [];
  for (const match of text.matchAll(pattern)) {
    const value = trimUrl(match[0]);
    if (!value || /^(?:https?:\/\/|www\.|mailto:)$/i.test(value)) continue;
    if (/^mailto:/i.test(value) && !value.includes('@')) continue;
    found.push(value);
  }
  return found;
}

const FINDERS = {
  emails: { find: findEmails, key: (value) => value.toLowerCase() },
  mentions: { find: findMentions, key: (value) => value.toLowerCase() },
  numbers: { find: findNumbers },
  phones: { find: findPhones },
  urls: { find: findUrls },
};

/**
 * Groups the matches by value, keeps the first spelling of each and counts the rest.
 * Returns { items: [{ value, count }], total }.
 */
export function findMatches(text, kind, options = {}) {
  const finder = FINDERS[kind];
  if (!finder) throw new Error(`Unknown finder "${kind}".`);
  const { sort = false, ...rest } = options;
  const values = finder.find(String(text ?? ''), rest);
  const groups = new Map();
  for (const value of values) {
    const key = finder.key ? finder.key(value) : value;
    const entry = groups.get(key);
    if (entry) entry.count += 1;
    else groups.set(key, { value, count: 1 });
  }
  const items = [...groups.values()];
  if (sort) items.sort((a, b) => a.value.localeCompare(b.value, 'en', { numeric: true, sensitivity: 'base' }));
  return { items, total: values.length };
}

/* ---------- Duplicate and overused words ---------- */

const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;

/**
 * Splits the text into words, reports neighbouring repeats and counts the words used more than once.
 * Returns { words, distinct, doubles, repeated }; doubles carry a phrase, a position and a context.
 */
export function analyseWords(text, { ignoreCase = true, minLength = 3 } = {}) {
  const source = String(text ?? '');
  const tokens = [...source.matchAll(WORD)]
    .filter((match) => /\p{L}/u.test(match[0]))
    .map((match) => ({ text: match[0], start: match.index, end: match.index + match[0].length }));
  const key = (token) => (ignoreCase ? token.text.toLowerCase() : token.text);

  const doubles = [];
  for (let index = 1; index < tokens.length; index += 1) {
    if (key(tokens[index]) !== key(tokens[index - 1])) continue;
    const first = Math.max(0, index - 4);
    const last = Math.min(tokens.length - 1, index + 2);
    let context = source.slice(tokens[first].start, tokens[last].end).replace(/\s+/g, ' ').trim();
    if (first > 0) context = `...${context}`;
    if (last < tokens.length - 1) context = `${context}...`;
    doubles.push({
      phrase: `${tokens[index - 1].text} ${tokens[index].text}`,
      position: index,
      context,
    });
  }

  const counts = new Map();
  for (const token of tokens) {
    if (characterCount(token.text) < minLength) continue;
    const word = key(token);
    const entry = counts.get(word);
    if (entry) entry.count += 1;
    else counts.set(word, { word, count: 1 });
  }
  const repeated = [...counts.values()]
    .filter((entry) => entry.count > 1)
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, 'en', { sensitivity: 'base' }));

  return { words: tokens.length, distinct: new Set(tokens.map(key)).size, doubles, repeated };
}
