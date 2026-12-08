import { el } from '../lib/dom.js';
import { cleanTrackingUrl } from '../lib/wave3.js';
import { button, copyWithToast, field, stack, stats, table, textarea, textInput } from '../ui.js';

const SAMPLE = [
  'https://example.com/blog/launch?utm_source=twitter&utm_medium=social&id=42&fbclid=IwAR0xyz',
  'https://shop.example.org/item?sku=A9&gclid=CjwKCAiA&ref=newsletter&color=black',
].join('\n');

export default {
  mount(root, ctx) {
    const inBox = textarea({
      value: ctx.text || SAMPLE,
      rows: 5,
      placeholder: 'Paste one or more URLs (one per line) containing tracking parameters',
      'aria-label': 'Input URLs',
      onInput: runClean,
    });
    const extraIn = textInput('', { placeholder: 'Optional extra param names, e.g. src, partner', 'aria-label': 'Extra params to remove', onInput: runClean });
    const outBox = textarea({ value: '', rows: 5, readOnly: true, mono: true, 'aria-label': 'Cleaned URLs' });
    const statSlot = el('div');
    const breakdownSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function runClean() {
      const lines = (inBox.value || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const extras = (extraIn.value || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (!lines.length) {
        outBox.value = '';
        statSlot.replaceChildren();
        breakdownSlot.replaceChildren();
        status.textContent = 'Paste one or more URLs above.';
        status.className = 'tool-status';
        return;
      }
      let strippedCount = 0;
      let badLines = 0;
      const cleanedLines = [];
      const removedRows = [];

      for (const line of lines) {
        try {
          const res = cleanTrackingUrl(line, extras);
          cleanedLines.push(res.cleaned);
          strippedCount += res.removed.length;
          for (const [k, v] of res.removed) removedRows.push([k, v || '(empty)', line]);
        } catch {
          badLines += 1;
          cleanedLines.push(line);
        }
      }

      outBox.value = cleanedLines.join('\n');
      statSlot.replaceChildren(stats([
        ['URLs processed', String(lines.length)],
        ['Trackers removed', String(strippedCount)],
        ['Invalid lines kept', String(badLines)],
      ]));
      breakdownSlot.replaceChildren(...(removedRows.length ? [table(['Removed param', 'Value', 'Source URL'], removedRows.slice(0, 30))] : []));
      status.textContent = `Cleaned ${lines.length} URL(s); stripped ${strippedCount} tracking parameters.`;
      status.className = badLines ? 'tool-status' : 'tool-status is-ok';
    }

    root.append(stack(
      inBox,
      field('Extra query keys to strip (comma-separated)', extraIn),
      el('div', { class: 'toolbar' },
        button('Copy cleaned URLs', () => outBox.value && copyWithToast(outBox.value, 'Cleaned URLs copied'), { variant: 'primary', size: 'sm' }),
        button('Load example', () => { inBox.value = SAMPLE; runClean(); }, { size: 'sm' })),
      outBox,
      status,
      statSlot,
      breakdownSlot,
    ));

    runClean();
  },
};
