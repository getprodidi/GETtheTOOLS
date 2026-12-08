import { el } from '../lib/dom.js';
import { button, field, notice, stack, stats } from '../ui.js';

const pad = (value) => String(value).padStart(2, '0');

const toLocalValue = (date) => (
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
);

const longDate = (date) => new Intl.DateTimeFormat('en-US', {
  weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(date);

export default {
  mount(root, ctx) {
    const nextYear = new Date(new Date().getFullYear() + 1, 0, 1, 0, 0, 0);
    const targetInput = el('input', {
      class: 'input', type: 'datetime-local', value: toLocalValue(nextYear),
      onInput: paint, 'aria-label': 'Target date and time',
    });

    const heading = el('p', { class: 'field__label' }, 'Time remaining');
    const targetLine = el('p', { class: 'muted' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const figureRow = stats([['Days', '0'], ['Hours', '0'], ['Minutes', '0'], ['Seconds', '0']]);
    const values = [...figureRow.querySelectorAll('.stat__value')];

    function setFigures(days, hours, minutes, seconds) {
      values[0].textContent = String(days);
      values[1].textContent = pad(hours);
      values[2].textContent = pad(minutes);
      values[3].textContent = pad(seconds);
    }

    function clear(message) {
      status.textContent = message;
      status.className = 'tool-status is-error';
      heading.textContent = 'Countdown';
      targetLine.textContent = '';
      setFigures('–', 0, 0, 0);
    }

    function paint() {
      const raw = targetInput.value;
      if (!raw) {
        clear('Pick a date and time.');
        return;
      }
      const target = new Date(raw);
      if (Number.isNaN(target.getTime())) {
        clear('That date and time cannot be read.');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';
      targetLine.textContent = longDate(target);

      const difference = target.getTime() - Date.now();
      const future = difference > 0;
      heading.textContent = future ? 'Time remaining' : 'Time since';

      let rest = Math.abs(difference);
      const days = Math.floor(rest / 86400000);
      rest -= days * 86400000;
      const hours = Math.floor(rest / 3600000);
      rest -= hours * 3600000;
      const minutes = Math.floor(rest / 60000);
      rest -= minutes * 60000;
      const seconds = Math.floor(rest / 1000);

      setFigures(days, hours, minutes, seconds);
    }

    function setTarget(date) {
      targetInput.value = toLocalValue(date);
      paint();
    }

    const interval = setInterval(paint, 250);
    ctx.onCleanup(() => clearInterval(interval));

    root.append(stack(
      field('Target date and time', targetInput),
      el('div', { class: 'toolbar' },
        button('Next new year', () => setTarget(new Date(new Date().getFullYear() + 1, 0, 1, 0, 0, 0)), { size: 'sm' }),
        button('Tomorrow at 9:00', () => {
          const now = new Date();
          setTarget(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0));
        }, { size: 'sm' }),
        button('In one hour', () => {
          const date = new Date(Date.now() + 3600000);
          date.setSeconds(0, 0);
          setTarget(date);
        }, { size: 'sm' })),
      status,
      el('div', { class: 'panel stack' }, heading, figureRow, targetLine),
      notice('The countdown follows this device clock and time zone. A wrong system clock gives a wrong countdown, and a background tab may skip a second until it is active again.', 'info'),
    ));
    paint();
  },
};
