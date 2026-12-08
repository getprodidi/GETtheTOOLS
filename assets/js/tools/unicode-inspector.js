import { el } from '../lib/dom.js';
import { button, codeBlock, stack, stats, table, textarea } from '../ui.js';

const SAMPLE = 'Hi\u00A0there!\tLine\u200Btwo\nCafé ☕';

const INVISIBLE = {
  ' ': ['·', 'SPACE (U+0020)'],
  '\u00A0': ['⍽', 'NBSP (U+00A0)'],
  '\t': ['→', 'TAB (U+0009)'],
  '\n': ['↵\n', 'LF (U+000A)'],
  '\r': ['␍', 'CR (U+000D)'],
  '\u200B': ['[ZWSP]', 'ZERO WIDTH SPACE (U+200B)'],
  '\u200D': ['[ZWJ]', 'ZERO WIDTH JOINER (U+200D)'],
  '\uFEFF': ['[BOM]', 'BYTE ORDER MARK (U+FEFF)'],
};

export default {
  mount(root, ctx) {
    const input = textarea({ value: ctx.text || SAMPLE, rows: 4, mono: true, placeholder: 'Paste text to inspect code points and invisible whitespace', 'aria-label': 'Input text', onInput: inspect });
    const statSlot = el('div');
    const visBlock = codeBlock('');
    const tableSlot = el('div');

    function inspect() {
      const chars = [...input.value];
      const enc = new TextEncoder();
      const utf8Bytes = enc.encode(input.value).length;
      let nonAscii = 0;
      let hiddenCount = 0;

      const vis = chars.map((ch) => {
        if (INVISIBLE[ch]) {
          if (ch !== ' ') hiddenCount += 1;
          return INVISIBLE[ch][0];
        }
        return ch;
      }).join('');
      visBlock.pre.textContent = vis;

      const rows = chars.slice(0, 120).map((ch, idx) => {
        const cp = ch.codePointAt(0);
        if (cp > 127) nonAscii += 1;
        const hexCp = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
        const utf8Hex = [...enc.encode(ch)].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
        const display = INVISIBLE[ch] ? INVISIBLE[ch][1] : ch;
        return [String(idx + 1), display, hexCp, String(cp), utf8Hex, `&#${cp};`];
      });

      statSlot.replaceChildren(stats([
        ['Characters (code points)', String(chars.length)],
        ['UTF-16 length', String(input.value.length)],
        ['UTF-8 bytes', String(utf8Bytes)],
        ['Non-ASCII / hidden', `${nonAscii} / ${hiddenCount}`],
      ]));

      tableSlot.replaceChildren(rows.length
        ? table(['#', 'Character', 'Code point', 'Decimal', 'UTF-8 hex', 'HTML entity'], rows)
        : el('span'));
    }

    root.append(stack(
      input,
      el('div', { class: 'toolbar' },
        button('Load example', () => { input.value = SAMPLE; inspect(); }),
        button('Clear', () => { input.value = ''; inspect(); })),
      statSlot,
      el('div', { class: 'stack' }, el('span', { class: 'field__label' }, 'Whitespace & invisible character visualizer'), visBlock.el),
      tableSlot,
    ));
    inspect();
  },
};
