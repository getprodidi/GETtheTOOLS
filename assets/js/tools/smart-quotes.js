import { el } from '../lib/dom.js';
import { convertSmartQuotes, toggleLineNumbers } from '../lib/wave3.js';
import { button, checkbox, copyWithToast, field, numberInput, segmented, stack, textInput, textarea } from '../ui.js';

const SAMPLE = '\u201CClean code\u201D isn\u2019t about tricks\u2014it\u2019s clarity\u2026';

export default {
  mount(root, ctx) {
    let mode = 'straighten';
    let dashes = true;
    let ellipsis = true;

    const inBox = textarea({
      value: ctx.text || SAMPLE,
      rows: 6,
      placeholder: 'Paste text with curly quotes, em dashes, or lines to number',
      'aria-label': 'Input text',
      onInput: runQuotes,
    });
    const outBox = textarea({ value: '', rows: 6, readOnly: true, 'aria-label': 'Output text' });

    const modeSeg = segmented('sq-mode', [['straighten', 'Curly -> Straight'], ['curl', 'Straight -> Curly']], mode, (v) => { mode = v; runQuotes(); }, { label: 'Quote direction' });
    const dashCheck = checkbox('Normalize em/en dashes (-- / -)', dashes, (v) => { dashes = v; runQuotes(); });
    const ellipCheck = checkbox('Normalize ellipsis (...)', ellipsis, (v) => { ellipsis = v; runQuotes(); });
    const startIn = numberInput(1, { min: 0, step: 1 });
    const sepIn = textInput('. ', { placeholder: '. ', 'aria-label': 'Line number separator' });

    function runQuotes() {
      outBox.value = convertSmartQuotes(inBox.value, { mode, dashes, ellipsis });
    }

    root.append(stack(
      inBox,
      el('div', { class: 'options' }, modeSeg, dashCheck, ellipCheck,
        el('div', { class: 'grid-2' }, field('Numbering start', startIn), field('Number separator', sepIn)),
        el('div', { class: 'toolbar' },
          button('Add line numbers', () => { outBox.value = toggleLineNumbers(inBox.value, { remove: false, start: Number(startIn.value) || 1, separator: sepIn.value || '. ', pad: true }); }, { size: 'sm' }),
          button('Strip line numbers', () => { outBox.value = toggleLineNumbers(inBox.value, { remove: true }); }, { size: 'sm' }),
          button('Copy result', () => outBox.value && copyWithToast(outBox.value, 'Result copied'), { variant: 'primary', size: 'sm' }),
          button('Load example', () => { inBox.value = SAMPLE; runQuotes(); }, { size: 'sm' }))),
      outBox,
    ));

    runQuotes();
  },
};
