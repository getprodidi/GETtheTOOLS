// Case conversion, slugs, sorting, replacing and comparing lines. Pure functions, usable in Node.
import { randomInt, shuffle } from './random.js';

// "helloWorld" and "HTMLParser" split into words; so do spaces, dashes and dots.
export function splitWords(text) {
  return String(text)
    .replace(/([a-z0-9])([A-Z])/gu, '$1 $2')
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

export const CASE_MODES = [
  ['upper', 'UPPER CASE'], ['lower', 'lowercase'], ['title', 'Title Case'], ['sentence', 'Sentence case'],
  ['camel', 'camelCase'], ['pascal', 'PascalCase'], ['snake', 'snake_case'], ['kebab', 'kebab-case'],
  ['constant', 'CONSTANT_CASE'], ['invert', 'sWAP cASE'],
];

export function convertCase(text, mode) {
  switch (mode) {
    case 'upper': return text.toUpperCase();
    case 'lower': return text.toLowerCase();
    // An apostrophe does not start a new word, so "don't" becomes "Don't".
    case 'title': return text.toLowerCase().replace(/(^|[^'\p{L}])(\p{L})(\p{L}*)/gu, (_, before, first, rest) => before + first.toUpperCase() + rest);
    // A dot between digits is a decimal point, not the end of a sentence.
    case 'sentence': return text
      .toLowerCase()
      .replace(/(\d)\.(\d)/g, '$1\u0000$2')
      .replace(/(^\s*|[.!?]\s+|[\r\n]+\s*)(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase())
      .replace(/\u0000/g, '.');
    case 'camel': return splitWords(text).map((word, index) => (index ? capitalize(word) : word.toLowerCase())).join('');
    case 'pascal': return splitWords(text).map(capitalize).join('');
    case 'snake': return splitWords(text).map((word) => word.toLowerCase()).join('_');
    case 'kebab': return splitWords(text).map((word) => word.toLowerCase()).join('-');
    case 'constant': return splitWords(text).map((word) => word.toUpperCase()).join('_');
    case 'invert': return [...text].map((char) => (char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase())).join('');
    default: return text;
  }
}

/** "Café déja vu, part 2!" with "-" becomes "cafe-deja-vu-part-2". */
export function slugify(text, separator = '-') {
  const words = String(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return words.split(' ').join(separator);
}

export const SORT_ORDERS = [
  ['asc', 'A to Z'], ['desc', 'Z to A'], ['length', 'Shortest first'], ['length-desc', 'Longest first'],
  ['reverse', 'Reverse the order'], ['shuffle', 'Random order'],
];

export function sortLines(text, { order = 'asc', unique = false, ignoreCase = false, natural = false } = {}) {
  const lines = text.split(/\r?\n/);
  const trailingNewline = lines.length > 1 && lines.at(-1) === '';
  if (trailingNewline) lines.pop();

  const kept = unique ? firstOccurrences(lines, ignoreCase ? (line) => line.toLowerCase() : (line) => line) : lines;
  const { compare } = new Intl.Collator(undefined, { numeric: natural, sensitivity: ignoreCase ? 'base' : 'variant' });
  const byLength = (a, b) => a.length - b.length || compare(a, b);
  switch (order) {
    case 'desc': kept.sort((a, b) => compare(b, a)); break;
    case 'length': kept.sort(byLength); break;
    case 'length-desc': kept.sort((a, b) => byLength(b, a)); break;
    case 'reverse': kept.reverse(); break;
    case 'shuffle': shuffle(kept).forEach((line, index) => { kept[index] = line; }); break;
    default: kept.sort(compare);
  }
  if (trailingNewline) kept.push('');
  return kept.join('\n');
}

function firstOccurrences(items, keyOf) {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Keeps the first copy of each line. */
export function uniqueLines(text, { ignoreCase = false, trim = false, keepBlank = true } = {}) {
  const seen = new Set();
  const kept = [];
  let removed = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!keepBlank && !line.trim()) {
      removed += 1;
      continue;
    }
    let key = trim ? line.trim() : line;
    if (ignoreCase) key = key.toLowerCase();
    if (seen.has(key)) {
      removed += 1;
      continue;
    }
    seen.add(key);
    kept.push(line);
  }
  return { text: kept.join('\n'), removed };
}

export const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Replaces every match. In plain-text mode the pattern is taken literally and so is the replacement;
 * in regex mode, "$1" and "$<name>" in the replacement refer to captured groups.
 */
export function replaceText(text, find, replacement, { regex = false, ignoreCase = false, wholeWord = false } = {}) {
  if (!find) return { text, count: 0 };
  const source = regex ? find : escapeRegExp(find);
  // A word boundary only makes sense next to a letter or digit.
  const body = wholeWord ? `${/\w/.test(find[0]) ? '\\b' : ''}(?:${source})${/\w/.test(find.at(-1)) ? '\\b' : ''}` : source;
  const pattern = new RegExp(body, `g${ignoreCase ? 'i' : ''}`);
  return { text: text.replace(pattern, regex ? replacement : () => replacement), count: (text.match(pattern) || []).length };
}

/**
 * Line-by-line comparison. Returns runs of { type: 'same' | 'remove' | 'add', lines }.
 */
export function diffLines(before, after, { ignoreWhitespace = false } = {}) {
  const a = before.split('\n');
  const b = after.split('\n');
  if (a.length * b.length > 4000000) throw new Error('These texts are too long to compare here.');
  const same = (x, y) => (ignoreWhitespace ? a[x].trim() === b[y].trim() : a[x] === b[y]);

  // Longest common subsequence, from the end of both texts.
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i * width + j] = same(i, j)
        ? table[(i + 1) * width + j + 1] + 1
        : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }

  const runs = [];
  const push = (type, line) => {
    const last = runs.at(-1);
    if (last && last.type === type) last.lines.push(line);
    else runs.push({ type, lines: [line] });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (same(i, j)) {
      push('same', a[i]);
      i += 1;
      j += 1;
    } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
      push('remove', a[i]);
      i += 1;
    } else {
      push('add', b[j]);
      j += 1;
    }
  }
  while (i < a.length) push('remove', a[i++]);
  while (j < b.length) push('add', b[j++]);
  return runs;
}

// The words of the classical Lorem ipsum passage, which is nonsense Latin.
const LOREM = ('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua '
  + 'enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in '
  + 'reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa '
  + 'qui officia deserunt mollit anim id est laborum').split(' ');

export function loremSentence() {
  const length = 6 + randomInt(9);
  const words = Array.from({ length }, () => LOREM[randomInt(LOREM.length)]);
  if (length > 8) words.splice(3 + randomInt(length - 5), 0, ',');
  return `${capitalize(words.join(' ').replace(' ,', ','))}.`;
}

/** Placeholder text. Returns plain paragraphs; `html` wraps each in a <p> element. */
export function loremIpsum({ paragraphs = 3, min = 3, max = 6, startClassic = true, html = false } = {}) {
  const count = Math.max(1, Math.min(50, paragraphs));
  const spread = Math.max(0, Math.min(20, max - min));
  const blocks = Array.from({ length: count }, () => {
    const sentenceCount = min + randomInt(spread + 1);
    const sentences = Array.from({ length: sentenceCount }, loremSentence);
    return sentences.join(' ');
  });
  if (startClassic) blocks[0] = `Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.${blocks[0].replace(/^[^.]*\./, '')}`;
  return html ? blocks.map((block) => `<p>${block}</p>`).join('\n\n') : blocks.join('\n\n');
}

const HASHTAG_SUFFIXES = ['tips', 'ideas', 'life', 'love', 'daily', 'world', 'guide', 'inspiration', 'community', 'club', 'goals', 'style', 'diy', 'quotes'];

/** Hashtag variations for a topic: the words alone, the whole topic and the topic with common endings. */
export function buildHashtags(topic) {
  const words = splitWords(topic);
  if (!words.length) return [];
  const tags = new Set();
  const add = (word) => {
    const tag = `#${word.replace(/_/g, '').replace(/[^#\p{L}\p{N}]/gu, '')}`;
    if (tag.length > 1) tags.add(tag);
  };
  words.filter((word) => word.length > 2).forEach((word) => add(word.charAt(0).toLowerCase() + word.slice(1)));
  const whole = words.map((word, index) => (index ? capitalize(word) : word.toLowerCase())).join('');
  add(whole);
  HASHTAG_SUFFIXES.forEach((suffix) => add(`${whole}${capitalize(suffix)}`));
  return [...tags];
}
