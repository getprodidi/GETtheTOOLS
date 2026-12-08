import { el } from '../lib/dom.js';
import { extractPatterns } from '../lib/text-extra.js';
import { checkbox, field, openTextButton, resultActions, select, stack, stats, textarea, button } from '../ui.js';

const KINDS = [
  ['emails', 'Email addresses'],
  ['urls', 'Web URLs (http/https)'],
  ['ips', 'IPv4 addresses'],
  ['phones', 'Phone numbers'],
  ['numbers', 'Numbers'],
  ['hashtags', '#Hashtags'],
  ['mentions', '@Mentions'],
  ['hexColors', 'Hex colors (#RGB/#RRGGBB)'],
];

const SAMPLE = `Reach support@example.org or billing@northwind.io before 2026-12-31.
Docs: https://getthetools.local/guide/ and https://example.com/status
Servers: 192.168.1.10, 10.0.4.25, +1 (415) 555-0192
Palette #c2410c #fffdf9 #1d1b17 | @getthetools #local #privacy`;

export default {
  mount(root, ctx) {
    let kind = 'emails';
    let uniqueOnly = true;
    let sortResults = false;

    const input = textarea({ value: ctx.text || '', rows: 8, placeholder: 'Paste text, logs, HTML, or CSV content here', onInput: update, 'aria-label': 'Source text' });
    const output = textarea({ rows: 8, mono: true, readOnly: true, 'aria-label': 'Extracted matches' });
    const statsSlot = el('div');
    const actions = resultActions({ getText: () => output.value, filename: () => `extracted-${kind}.txt` });

    const kindSelect = select(KINDS, kind, (v) => { kind = v; update(); });
    const uniqueCheck = checkbox('Remove duplicates', uniqueOnly, (on) => { uniqueOnly = on; update(); });
    const sortCheck = checkbox('Sort alphabetically', sortResults, (on) => { sortResults = on; update(); });

    function update() {
      const text = input.value;
      if (!text.trim()) {
        output.value = '';
        statsSlot.replaceChildren();
        actions.sync();
        return;
      }
      const allMatches = extractPatterns(text, kind, { unique: false, sort: false });
      const shown = extractPatterns(text, kind, { unique: uniqueOnly, sort: sortResults });
      output.value = shown.join('\n');
      actions.sync();
      statsSlot.replaceChildren(stats([
        ['Total matches', String(allMatches.length)],
        ['Shown lines', String(shown.length)],
      ]));
    }

    root.append(stack(
      field('Input text', input),
      el('div', { class: 'options' },
        field('Pattern to extract', kindSelect),
        el('div', { class: 'checks' }, uniqueCheck, sortCheck)),
      el('div', { class: 'toolbar' },
        actions.el,
        openTextButton((t) => { input.value = t; update(); }),
        button('Load example', () => { input.value = SAMPLE; update(); }),
        button('Clear', () => { input.value = ''; update(); input.focus(); })),
      statsSlot,
      field('Extracted items (one per line)', output),
    ));
    update();
  },
};
