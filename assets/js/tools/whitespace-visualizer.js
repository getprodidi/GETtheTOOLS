import { el } from '../lib/dom.js';
import { inspectWhitespaceChars, stripInvisibleChars } from '../lib/wave3.js';
import { button, checkbox, copyWithToast, stack, stats, table, textarea } from '../ui.js';

const SAMPLE = 'Hello\u00A0World!\tIndent\r\nLine\u200Btwo\uFEFF with zero-width & NBSP.';

export default {
  mount(root, ctx) {
    let convertNbsp = true;
    const inBox = textarea({
      value: ctx.text || SAMPLE,
      rows: 5,
      placeholder: 'Paste text or code to reveal hidden whitespace, zero-width marks, BOM, and bidi overrides',
      'aria-label': 'Input text',
      onInput: scan,
    });
    const nbspCheck = checkbox('Convert non-breaking space (NBSP) to regular space on clean', convertNbsp, (v) => { convertNbsp = v; });
    const visPre = el('pre', { class: 'output', style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } });
    const statSlot = el('div');
    const tableSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function scan() {
      const res = inspectWhitespaceChars(inBox.value);
      visPre.textContent = res.visual || '(Empty)';
      const hiddenTotal = res.counts.nbsp + res.counts.zeroWidth + res.counts.bidi + res.counts.softHyphen;
      statSlot.replaceChildren(stats([
        ['Spaces / Tabs', `${res.counts.spaces} / ${res.counts.tabs}`],
        ['Line endings (LF / CR)', `${res.counts.lf} / ${res.counts.cr}`],
        ['NBSP (U+00A0)', String(res.counts.nbsp)],
        ['Invisible / Bidi chars', String(res.counts.zeroWidth + res.counts.bidi + res.counts.softHyphen)],
      ]));
      tableSlot.replaceChildren(...(res.invisible.length
        ? [table(['Offset', 'Code point', 'Character name'], res.invisible.slice(0, 50).map((r) => [String(r.index), r.code, r.name]))]
        : []));
      status.textContent = hiddenTotal
        ? `Detected ${hiddenTotal} hidden or non-standard whitespace character(s).`
        : 'No invisible Unicode or NBSP traps detected.';
      status.className = hiddenTotal ? 'tool-status is-error' : 'tool-status is-ok';
    }

    root.append(stack(
      inBox,
      nbspCheck,
      el('div', { class: 'toolbar' },
        button('Clean invisible chars', () => {
          inBox.value = stripInvisibleChars(inBox.value, { convertNbsp });
          scan();
        }, { variant: 'primary', size: 'sm' }),
        button('Copy cleaned text', () => copyWithToast(stripInvisibleChars(inBox.value, { convertNbsp }), 'Cleaned text copied'), { size: 'sm' }),
        button('Load example', () => { inBox.value = SAMPLE; scan(); }, { size: 'sm' })),
      status,
      statSlot,
      el('div', { class: 'stack' }, el('span', { class: 'field__label' }, 'Visualized characters (· space, → tab, ¶ LF, ↵ CR)'), visPre),
      tableSlot,
    ));

    scan();
  },
};
