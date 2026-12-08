import { formatDateTime, offsetLabel, parseDateInput, readInstant, relativeTime, zoneTimes } from '../lib/time.js';
import { el } from '../lib/dom.js';
import { button, copyField, field, stack, table, textInput } from '../ui.js';

// "2026-12-05T14:03:07", the form a date-and-time input uses.
const pickerValue = (date) => `${formatDateTime(date).replace(' ', 'T')}`;

export default {
  mount(root, ctx) {
    const input = textInput('', {
      placeholder: '1700000000, 1700000000123 or 2024-01-15 10:30', class: 'input input--mono', spellcheck: false, onInput: render, 'aria-label': 'Timestamp or date',
    });
    const picker = el('input', {
      class: 'input', type: 'datetime-local', step: '1', 'aria-label': 'Pick a date and time',
      onInput: () => {
        const date = parseDateInput(picker.value);
        if (date) {
          input.value = String(Math.floor(date.getTime() / 1000));
          render();
        }
      },
    });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const note = el('p', { class: 'field__hint' });
    const values = {
      seconds: copyField('Unix time (seconds)'), milliseconds: copyField('Unix time (milliseconds)'),
      local: copyField('Local time'), utc: copyField('UTC'), iso: copyField('ISO 8601'), relative: copyField('Relative to now'),
    };
    const zones = el('div');

    function render() {
      if (!input.value.trim()) {
        for (const item of Object.values(values)) item.set('');
        note.textContent = '';
        zones.replaceChildren();
        status.textContent = 'Enter a timestamp or a date.';
        status.className = 'tool-status';
        return;
      }
      let instant;
      try {
        instant = readInstant(input.value);
      } catch (err) {
        for (const item of Object.values(values)) item.set('');
        zones.replaceChildren();
        note.textContent = '';
        status.textContent = err.message;
        status.className = 'tool-status is-error';
        return;
      }
      const { date } = instant;
      values.seconds.set(String(Math.floor(date.getTime() / 1000)));
      values.milliseconds.set(String(date.getTime()));
      values.local.set(formatDateTime(date));
      values.utc.set(formatDateTime(date, { utc: true }));
      values.iso.set(date.toISOString());
      values.relative.set(relativeTime(date));
      note.textContent = {
        seconds: 'Read as seconds.', milliseconds: 'Read as milliseconds.', 'date string': 'Read as a date in this time zone.',
      }[instant.source];
      picker.value = pickerValue(date);
      status.textContent = '';
      status.className = 'tool-status';
      zones.replaceChildren(el('h3', { class: 'options__title' }, 'The same moment elsewhere'),
        table(['City', 'Time', 'Day', 'Offset'], zoneTimes(date).map((zone) => [
          zone.error ? zone.zone : zone.label, zone.time ?? '', zone.error ? '' : `${zone.weekday} ${zone.day} ${zone.month}`, offsetLabel(zone.offset)])));
    }

    root.append(stack(
      el('div', { class: 'row' },
        field('Unix timestamp or date', input),
        field('Or pick a date and time', picker),
        button('Now', () => {
          input.value = String(Math.floor(Date.now() / 1000));
          render();
        }, { icon: 'clock' })),
      values.seconds.el, values.milliseconds.el, values.local.el, values.utc.el, values.iso.el, values.relative.el,
      note,
      status,
      zones,
    ));
    if (ctx.text) {
      input.value = ctx.text.trim();
      render();
    }
  },
};
