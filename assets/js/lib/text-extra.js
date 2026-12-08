// Morse code, NATO phonetic alphabet, structured pattern extraction, and multi-size ICO packing.

const MORSE = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..',
  J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', '/': '-..-.', '-': '-....-', '@': '.--.-.',
};

const REVERSE_MORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

const NATO = {
  A: 'Alfa', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf',
  H: 'Hotel', I: 'India', J: 'Juliett', K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November',
  O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango', U: 'Uniform',
  V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu',
  0: 'Zero', 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Niner',
};

export function encodeMorse(text) {
  return String(text ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => [...word.toUpperCase()].map((ch) => MORSE[ch]).filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' / ');
}

export function decodeMorse(morse) {
  const words = String(morse ?? '').trim().split(/\s*\/\s*|\s{3,}/).filter(Boolean);
  return words.map((word) => word
    .trim()
    .split(/\s+/)
    .map((code) => REVERSE_MORSE[code] ?? '?')
    .join('')).join(' ');
}

export function toNatoPhonetic(text) {
  return String(text ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => [...word.toUpperCase()].map((ch) => NATO[ch] || ch).join(' '))
    .join(' | ');
}

const EXTRACTORS = {
  emails: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  urls: /https?:\/\/[^\s<>"'`)\]]+/gi,
  ips: /\b(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}\b/g,
  phones: /(?:\+?\d[\d\s().-]{6,}\d)/g,
  numbers: /-?\b\d+(?:\.\d+)?\b/g,
  hashtags: /#[a-zA-Z0-9_]+/g,
  mentions: /@[a-zA-Z0-9_.]+/g,
  hexColors: /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g,
};

export function extractPatterns(text, kind, { unique = true, sort = false } = {}) {
  const pattern = EXTRACTORS[kind];
  if (!pattern) throw new Error(`Unknown extraction pattern "${kind}".`);
  const regex = new RegExp(pattern.source, pattern.flags);
  let found = String(text ?? '').match(regex) || [];
  if (kind === 'phones') found = found.map((s) => s.trim());
  if (unique) found = [...new Set(found)];
  if (sort) found = [...found].sort((a, b) => a.localeCompare(b));
  return found;
}

/** Packs PNG-encoded square images into a standard Windows .ico container. entries: [{ size, bytes: Uint8Array }] */
export function buildIcoFromPngs(entries) {
  if (!entries?.length) throw new Error('Provide at least one PNG icon size.');
  const count = entries.length;
  const headerSize = 6 + count * 16;
  const totalBytes = headerSize + entries.reduce((sum, e) => sum + e.bytes.length, 0);
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true); // Reserved
  view.setUint16(2, 1, true); // Type: ICON
  view.setUint16(4, count, true);

  let dataOffset = headerSize;
  entries.forEach((entry, index) => {
    const dir = 6 + index * 16;
    const dim = entry.size >= 256 ? 0 : entry.size;
    out[dir] = dim;
    out[dir + 1] = dim;
    out[dir + 2] = 0; // Palette count
    out[dir + 3] = 0; // Reserved
    view.setUint16(dir + 4, 1, true); // Color planes
    view.setUint16(dir + 6, 32, true); // Bits per pixel
    view.setUint32(dir + 8, entry.bytes.length, true);
    view.setUint32(dir + 12, dataOffset, true);
    out.set(entry.bytes, dataOffset);
    dataOffset += entry.bytes.length;
  });
  return out;
}
