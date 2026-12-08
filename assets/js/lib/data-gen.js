// Pure helpers for synthetic datasets, HTML-to-Markdown conversion, text cleanup pipelines,
// PII redaction, n-gram phrase analysis, thread splitting, and Unicode fancy text reversers.
import { applyAlphabet, ALPHABETS } from './text21.js';

/* ---------- Mock Data Generator (deterministic Mulberry32) ---------- */

const FIRST = ['Mina', 'Sami', 'Rafi', 'Nadia', 'Elena', 'Tariq', 'Lina', 'Darius', 'Hannah', 'Kenji', 'Sofia', 'Mateo'];
const LAST = ['Hartono', 'Patel', 'Kowalski', 'Chen', 'Okafor', 'Jensen', 'Morales', 'Tanaka', 'Ali', 'Weber', 'Novak', 'Sato'];
const COMPANIES = ['Northline Labs', 'Bridgewater Co', 'Harbor Systems', 'Cedar Studio', 'Metro Freight', 'Solstice Digital'];
const CITIES = ['Jakarta', 'Leeds', 'Singapore', 'Toronto', 'Austin', 'Berlin', 'Tokyo', 'Sydney'];
const STATUSES = ['active', 'pending', 'paid', 'archived'];

export function createRng(seed = 42) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateMockDataset(fields, count = 20, seed = 2026) {
  const rng = createRng(seed);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const rows = [];
  for (let i = 0; i < count; i += 1) {
    const first = pick(FIRST);
    const last = pick(LAST);
    const record = {};
    for (const f of fields) {
      const name = f.name || f.type;
      switch (f.type) {
        case 'id': record[name] = i + 1; break;
        case 'uuid': record[name] = `${Math.floor(rng() * 0xffffffff).toString(16).padStart(8, '0')}-4a10-8b20-${Math.floor(rng() * 0xffffffffffff).toString(16).padStart(12, '0')}`; break;
        case 'name': record[name] = `${first} ${last}`; break;
        case 'email': record[name] = `${first.toLowerCase()}.${last.toLowerCase()}${i + 1}@example.com`; break;
        case 'company': record[name] = pick(COMPANIES); break;
        case 'city': record[name] = pick(CITIES); break;
        case 'amount': record[name] = Number((15 + rng() * 985).toFixed(2)); break;
        case 'date': {
          const day = String(1 + Math.floor(rng() * 28)).padStart(2, '0');
          const mon = String(1 + Math.floor(rng() * 12)).padStart(2, '0');
          record[name] = `2026-${mon}-${day}`;
          break;
        }
        case 'boolean': record[name] = rng() >= 0.4; break;
        case 'status': record[name] = pick(STATUSES); break;
        default: record[name] = `item-${i + 1}`;
      }
    }
    rows.push(record);
  }
  return rows;
}

/* ---------- HTML to Markdown (DOM-free regex/tag translator) ---------- */

export function htmlToMarkdown(html) {
  let s = String(html ?? '').replace(/\r\n/g, '\n');
  s = s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_, c) => `\n\`\`\`\n${c.trim()}\n\`\`\`\n`);
  s = s.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvl, txt) => `\n${'#'.repeat(Number(lvl))} ${txt.replace(/<[^>]+>/g, '').trim()}\n`);
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, txt) => `\n${txt.replace(/<[^>]+>/g, '').trim().split('\n').map((l) => `> ${l.trim()}`).join('\n')}\n`);
  s = s.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
  s = s.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*');
  s = s.replace(/<(del|s)[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~');
  s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`');
  s = s.replace(/<img[^>]*alt="([^"]*)"[^>]*src="([^"]*)"[^>]*>/gi, '![$1]($2)');
  s = s.replace(/<img[^>]*src="([^"]*)"[^>]*>/gi, '![]($1)');
  s = s.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, txt) => `[${txt.replace(/<[^>]+>/g, '').trim()}](${href})`);
  s = s.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, txt) => `- ${txt.replace(/<[^>]+>/g, '').trim()}\n`);
  s = s.replace(/<hr\s*\/?>/gi, '\n---\n');
  s = s.replace(/<br\s*\/?>/gi, '  \n');
  s = s.replace(/<\/p>/gi, '\n\n').replace(/<\/div>/gi, '\n').replace(/<[^>]+>/g, '');
  return s
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* ---------- Text cleaner pipeline, PII redactor, n-gram phrases ---------- */

export function cleanTextPipeline(text, opts = {}) {
  let s = String(text ?? '').replace(/\r\n/g, '\n');
  if (opts.stripHtml) s = s.replace(/<[^>]+>/g, ' ');
  if (opts.straightQuotes) s = s.replace(/[\u2018\u2019\u201a\u2039\u203a]/g, "'").replace(/[\u201c\u201d\u201e\u00ab\u00bb]/g, '"');
  if (opts.stripLineNumbers) s = s.replace(/^\s*\d{1,6}[:.)\-\t ]+/gm, '');
  if (opts.collapseSpaces) s = s.replace(/[^\S\n]+/g, ' ');
  if (opts.trimLines) s = s.split('\n').map((l) => l.trim()).join('\n');
  if (opts.removeBlankLines) s = s.split('\n').filter((l) => l.trim() !== '').join('\n');
  if (opts.addLineNumbers) {
    const lines = s.split('\n');
    const pad = String(lines.length).length;
    s = lines.map((l, i) => `${String(i + 1).padStart(pad, ' ')}: ${l}`).join('\n');
  }
  return s;
}

export function redactPiiText(text, {
  emails = true,
  phones = true,
  cards = true,
  ips = true,
  urls = false,
  custom = '',
  maskChar = '[REDACTED]',
} = {}) {
  let out = String(text ?? '');
  let count = 0;
  const sub = (pattern, label) => {
    out = out.replace(pattern, () => {
      count += 1;
      return maskChar === '████' ? '████████' : `[${label}]`;
    });
  };
  if (urls) sub(/https?:\/\/[^\s<>"']+/gi, 'URL');
  if (emails) sub(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, 'EMAIL');
  if (cards) sub(/\b(?:\d[ -]*?){13,16}\b/g, 'CARD');
  if (phones) sub(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{3,4}\b/g, 'PHONE');
  if (ips) sub(/\b(?:25[0-5]|2[0-4]\d|[01]?\d\d?)(?:\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)){3}\b/g, 'IP');
  if (custom.trim()) {
    for (const term of custom.split(',').map((x) => x.trim()).filter(Boolean)) {
      const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      sub(new RegExp(esc, 'gi'), 'REDACTED');
    }
  }
  return { text: out, count };
}

export function repeatedPhrases(text, { minWords = 2, maxWords = 4, minCount = 2 } = {}) {
  const words = String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').split(/\s+/).filter(Boolean);
  const counts = new Map();
  for (let len = minWords; len <= maxWords; len += 1) {
    for (let i = 0; i <= words.length - len; i += 1) {
      const phrase = words.slice(i, i + len).join(' ');
      counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= minCount)
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 60)
    .map(([phrase, count]) => ({ phrase, words: phrase.split(' ').length, count }));
}

/* ---------- Thread splitter ---------- */

export function splitSocialThread(text, limit = 280, { numbered = true } = {}) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const reserve = numbered ? 8 : 0; // room for " (12/12)"
  const cap = Math.max(40, limit - reserve);
  const words = clean.split(' ');
  const chunks = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= cap) {
      line = candidate;
    } else {
      if (line) chunks.push(line);
      line = word.length > cap ? word.slice(0, cap) : word;
    }
  }
  if (line) chunks.push(line);
  if (!numbered || chunks.length === 1) return chunks;
  return chunks.map((c, idx) => `${c} (${idx + 1}/${chunks.length})`);
}

/* ---------- Extra Unicode styles & Fancy-to-Plain reverser ---------- */

const SMALL_CAPS = {
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ',
  n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
};
const UPSIDE_DOWN = {
  a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ı', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ',
  n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
  A: '∀', B: '𐐒', C: 'Ɔ', D: 'ᗡ', E: 'Ǝ', F: 'Ⅎ', G: 'פ', H: 'H', I: 'I', J: 'ſ', K: 'ʞ', L: '˥', M: 'W',
  N: 'N', O: 'O', P: 'Ԁ', Q: 'Ό', R: 'ᴚ', S: 'S', T: '┴', U: '∩', V: 'Λ', W: 'M', X: 'X', Y: '⅄', Z: 'Z',
  1: 'Ɩ', 2: 'ᄅ', 3: 'Ɛ', 4: 'ㄣ', 5: 'ϛ', 6: '9', 7: 'ㄥ', 8: '8', 9: '6', 0: '0',
  '.': '˙', ',': "'", '?': '¿', '!': '¡', '(': ')', ')': '(', '[': ']', ']': '[',
};

const REVERSE_FANCY = (() => {
  const rev = Object.create(null);
  for (const map of Object.values(ALPHABETS)) {
    for (const [plain, styled] of Object.entries(map)) rev[styled] = plain;
  }
  for (const [plain, styled] of Object.entries(SMALL_CAPS)) rev[styled] = plain;
  return rev;
})();

export function transformExtraFancy(text, mode) {
  const src = String(text ?? '');
  if (mode === 'sansItalic') return applyAlphabet(src, 'sansItalic');
  if (mode === 'strikethrough') return [...src].map((c) => (/\s/.test(c) ? c : `${c}\u0336`)).join('');
  if (mode === 'underline') return [...src].map((c) => (/\s/.test(c) ? c : `${c}\u0332`)).join('');
  if (mode === 'smallCaps') return [...src].map((c) => SMALL_CAPS[c.toLowerCase()] ?? c).join('');
  if (mode === 'upsideDown') return [...src].map((c) => UPSIDE_DOWN[c] ?? c).reverse().join('');
  return src;
}

export function fancyToPlainAscii(text) {
  let out = '';
  for (const ch of String(text ?? '').replace(/[\u0300-\u036f]/g, '')) {
    if (REVERSE_FANCY[ch]) out += REVERSE_FANCY[ch];
    else out += ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  }
  return out;
}
