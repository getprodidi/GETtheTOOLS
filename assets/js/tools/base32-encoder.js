import { el } from '../lib/dom.js';
import { checkbox, field, row, segmented, select, stack, textTool } from '../ui.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** RFC 4648 Base32, uppercase A to Z and 2 to 7. */
export function encodeBase32(text, { pad = true, lower = false } = {}) {
  const bytes = new TextEncoder().encode(text);
  let out = '';
  let bits = 0;
  let value = 0;
  for (const byte of bytes) {
    value = ((value << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  if (pad) while (out.length % 8 !== 0) out += '=';
  return lower ? out.toLowerCase() : out;
}

/** Decodes Base32, ignoring spaces, hyphens and the case of the letters. */
export function decodeBase32(text) {
  const clean = String(text).replace(/[\s-]+/g, '').replace(/=+$/, '').toUpperCase();
  if (!clean) return new Uint8Array();
  const bad = [...clean].find((char) => !ALPHABET.includes(char));
  if (bad) {
    throw new Error(`The character "${bad}" is not Base32. The alphabet is A to Z and 2 to 7.`);
  }
  if ([1, 3, 6].includes(clean.length % 8)) {
    throw new Error('This is not valid Base32: the number of characters does not fit the encoding.');
  }
  const out = [];
  let bits = 0;
  let value = 0;
  for (const char of clean) {
    value = ((value << 5) | ALPHABET.indexOf(char)) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >>> bits) & 255);
    }
  }
  return new Uint8Array(out);
}

function toText(bytes) {
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), binary: false };
  } catch {
    return { text: new TextDecoder('latin1').decode(bytes), binary: true };
  }
}

const SAMPLE_TEXT = 'Hello world';
const SAMPLE_BASE32 = 'JBSWY3DPEB3W64TMMQ======';

export default {
  mount(root, ctx) {
    const state = { mode: 'encode', pad: true, lower: false };
    const note = el('span', { class: 'muted' });
    let tool;

    const encodeOptions = el('div', { class: 'stack' },
      field('Letters', select([['upper', 'Uppercase (A to Z, 2 to 7)'], ['lower', 'Lowercase (a to z, 2 to 7)']], 'upper', (value) => {
        state.lower = value === 'lower';
        tool.run();
      })),
      checkbox('Add padding with = to fill the last group', true, (on) => {
        state.pad = on;
        tool.run();
      }));

    tool = textTool({
      placeholder: 'Type text to encode, or paste Base32 to decode',
      outputLabel: 'Base32',
      filename: 'base32.txt',
      sample: () => (state.mode === 'encode' ? SAMPLE_TEXT : SAMPLE_BASE32),
      transform(raw) {
        if (!raw.trim()) {
          note.textContent = '';
          return '';
        }
        if (state.mode === 'encode') {
          const encoded = encodeBase32(raw, { pad: state.pad, lower: state.lower });
          note.textContent = `${new TextEncoder().encode(raw).length} bytes become ${encoded.replace(/=+$/, '').length} Base32 characters.`;
          return encoded;
        }
        const bytes = decodeBase32(raw);
        const decoded = toText(bytes);
        note.textContent = decoded.binary
          ? `${bytes.length} bytes. These are not valid UTF-8 text, so each byte was read as one Latin-1 character.`
          : `${bytes.length} bytes decoded.`;
        return decoded.text;
      },
      afterRun: ({ error }) => {
        if (error) note.textContent = '';
      },
      options: () => el('div', { class: 'stack' },
        row(
          segmented('base32-mode', [['encode', 'Encode'], ['decode', 'Decode']], state.mode, (value) => {
            state.mode = value;
            encodeOptions.hidden = value !== 'encode';
            tool.setOutputLabel(value === 'encode' ? 'Base32' : 'Decoded text');
            tool.run();
          }, { label: 'Direction' }),
          el('span', { class: 'muted' }, 'Letters are read in either case.')),
        encodeOptions,
        note),
    });

    root.append(stack(
      tool.el,
      el('p', { class: 'muted' }, 'Decoding ignores spaces, hyphens and the padding at the end, which is how one-time password secrets are usually written.'),
    ));
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
