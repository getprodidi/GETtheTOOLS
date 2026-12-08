import { el } from '../lib/dom.js';
import {
  binaryToUtf8, caesarCipher, fromUnicodeEscapes, hexToUtf8,
  rot47, toUnicodeEscapes, utf8ToBinary, utf8ToHex,
} from '../lib/dev-helpers.js';
import { field, numberInput, select, textTool } from '../ui.js';

const SAMPLE = 'Hello GETtheTOOLS 2026!';

export default {
  mount(root, ctx) {
    let mode = 'rot13';
    let shift = 13;

    const modeSel = select([
      ['rot13', 'ROT13 letter rotation'],
      ['caesar', 'Caesar shift (custom shift)'],
      ['rot47', 'ROT47 (all printable ASCII)'],
      ['uni-enc', 'Text -> \\uXXXX Unicode escapes'],
      ['uni-dec', '\\uXXXX Unicode escapes -> Text'],
      ['hex-enc', 'Text -> UTF-8 Hex bytes'],
      ['hex-dec', 'UTF-8 Hex bytes -> Text'],
      ['bin-enc', 'Text -> 8-bit Binary'],
      ['bin-dec', '8-bit Binary -> Text'],
    ], mode, (v) => {
      mode = v;
      shiftWrap.hidden = v !== 'caesar';
      tool.run();
    });
    const shiftIn = numberInput(shift, { min: -25, max: 25, step: 1, onInput: () => { shift = Number(shiftIn.value) || 0; tool.run(); } });
    const shiftWrap = field('Letter shift (-25 to +25)', shiftIn);
    shiftWrap.hidden = true;

    const tool = textTool({
      placeholder: 'Enter plain text, cipher text, hex, or binary',
      outputLabel: 'Result',
      filename: 'encoded.txt',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Encoding / Cipher'), field('Transform', modeSel), shiftWrap),
      transform(raw) {
        if (!raw) return '';
        switch (mode) {
          case 'rot13': return caesarCipher(raw, 13);
          case 'caesar': return caesarCipher(raw, shift);
          case 'rot47': return rot47(raw);
          case 'uni-enc': return toUnicodeEscapes(raw);
          case 'uni-dec': return fromUnicodeEscapes(raw);
          case 'hex-enc': return utf8ToHex(raw);
          case 'hex-dec': return hexToUtf8(raw);
          case 'bin-enc': return utf8ToBinary(raw);
          case 'bin-dec': return binaryToUtf8(raw);
          default: return raw;
        }
      },
    });

    root.append(tool.el);
    tool.set(ctx.text || SAMPLE);
  },
};
