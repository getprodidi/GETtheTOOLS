import { CRON_PRESETS, describeCron, nextCronRuns } from '../lib/cron.js';
import { el } from '../lib/dom.js';
import { formatDateTime } from '../lib/time.js';
import { button, checkbox, copyField, field, notice, stack, table, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    let useUtc = false;
    const exprInput = textInput(ctx.text?.trim() || '30 8 * * 1-5', {
      class: 'input input--mono', placeholder: 'e.g. */15 * * * *', onInput: update, 'aria-label': 'Cron expression',
    });
    const utcCheck = checkbox('Compute next runs in UTC', false, (on) => { useUtc = on; update(); });
    const summaryField = copyField('Human schedule');
    const errorSlot = el('div');
    const runsSlot = el('div');

    const presets = el('div', { class: 'chips' }, CRON_PRESETS.map(([expr, label]) => (
      button(`${label} (${expr})`, () => { exprInput.value = expr; update(); }, { size: 'sm', class: 'chip' })
    )));

    function update() {
      errorSlot.replaceChildren();
      try {
        const desc = describeCron(exprInput.value);
        const runs = nextCronRuns(exprInput.value, { count: 10, utc: useUtc });
        summaryField.set(desc);
        if (!runs.length) {
          runsSlot.replaceChildren(notice('No matching run occurs within the next 4 years.', 'warn'));
        } else {
          runsSlot.replaceChildren(table(
            ['#', useUtc ? 'UTC date & time' : 'Local date & time', 'ISO-8601'],
            runs.map((d, i) => [String(i + 1), formatDateTime(d, { utc: useUtc }), el('code', null, d.toISOString())]),
          ));
        }
      } catch (err) {
        summaryField.set('');
        errorSlot.replaceChildren(notice(err.message, 'error'));
        runsSlot.replaceChildren();
      }
    }

    root.append(stack(
      field('5-field cron expression (minute hour day month weekday)', exprInput, 'Supports *, lists (1,15), ranges (1-5), steps (*/10), JAN-DEC, SUN-SAT, and @daily/@hourly macros.'),
      el('div', { class: 'field' }, el('span', { class: 'field__label' }, 'Common schedules'), presets),
      utcCheck,
      errorSlot,
      summaryField.el,
      field('Next 10 scheduled runs', runsSlot),
    ));
    update();
  },
};
