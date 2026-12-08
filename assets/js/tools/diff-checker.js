import { el } from '../lib/dom.js';
import { diffLines } from '../lib/text.js';
import { button, checkbox, field, openTextButton, stack, textarea } from '../ui.js';

const BEFORE = 'The quick brown fox\njumps over\nthe lazy dog.\nNothing else.';
const AFTER = 'The quick brown fox\nleaps over\nthe lazy dog.\nNothing else.\nOne more line.';

export default {
  mount(root, ctx) {
    const settings = { ignoreWhitespace: false };
    const before = textarea({ placeholder: 'Original text', rows: 10, 'aria-label': 'Original text', onInput: render });
    const after = textarea({ placeholder: 'Changed text', rows: 10, 'aria-label': 'Changed text', onInput: render });
    const ignore = checkbox('Ignore spaces at the ends of lines', false, (on) => {
      settings.ignoreWhitespace = on;
      render();
    });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const result = el('div');

    function render() {
      if (!before.value && !after.value) {
        result.replaceChildren();
        status.textContent = 'Paste two texts to compare them line by line.';
        status.className = 'tool-status';
        return;
      }
      const runs = diffLines(before.value, after.value, { ignoreWhitespace: settings.ignoreWhitespace });
      const count = (type) => runs.filter((run) => run.type === type).reduce((sum, run) => sum + run.lines.length, 0);
      const added = count('add');
      const removed = count('remove');
      status.textContent = added || removed
        ? `${added} ${added === 1 ? 'line' : 'lines'} added, ${removed} ${removed === 1 ? 'line' : 'lines'} removed.`
        : 'The two texts are identical.';
      status.className = added || removed ? 'tool-status' : 'tool-status is-ok';

      let left = 0;
      let right = 0;
      const rows = [];
      const cell = (number, line, type) => el('td', { class: type || undefined }, line);
      const numberCell = (number) => el('td', { class: 'is-num' }, number || '');
      for (let index = 0; index < runs.length; index += 1) {
        const run = runs[index];
        const next = runs[index + 1];
        if (run.type === 'same') {
          for (const line of run.lines) {
            left += 1;
            right += 1;
            rows.push(el('tr', null, numberCell(left), cell(left, line), numberCell(right), cell(right, line)));
          }
        } else if (run.type === 'remove' && next?.type === 'add') {
          // A replacement: the removed line sits beside the line that took its place.
          const width = Math.max(run.lines.length, next.lines.length);
          for (let i = 0; i < width; i += 1) {
            left += 1;
            right += 1;
            rows.push(el('tr', null, numberCell(left), cell(left, run.lines[i] ?? '', 'is-remove'),
              numberCell(right), cell(right, next.lines[i] ?? '', 'is-add')));
          }
          index += 1;
        } else {
          for (const line of run.lines) {
            if (run.type === 'remove') {
              left += 1;
              rows.push(el('tr', null, numberCell(left), cell(left, line, 'is-remove'), numberCell(''), cell('', '')));
            } else {
              right += 1;
              rows.push(el('tr', null, numberCell(''), cell('', ''), numberCell(right), cell(right, line, 'is-add')));
            }
          }
        }
      }
      result.replaceChildren(el('div', { class: 'table-wrap' }, el('table', { class: 'diff' },
        el('thead', null, el('tr', null, el('th', null, ''), el('th', null, 'Original'), el('th', null, ''), el('th', null, 'Changed'))),
        el('tbody', null, rows))));
    }

    root.append(stack(
      el('div', { class: 'grid-2' }, field('Original text', before), field('Changed text', after)),
      el('div', { class: 'toolbar' }, ignore, el('span', { class: 'toolbar__spacer' }),
        button('Load example', () => {
          before.value = BEFORE;
          after.value = AFTER;
          render();
        }),
        button('Clear', () => {
          before.value = '';
          after.value = '';
          render();
          before.focus();
        })),
      status,
      result,
    ));
    if (ctx.text) after.value = ctx.text;
    render();
  },
};
