import { el } from '../lib/dom.js';
import { formatDate, parseDateInput } from '../lib/time.js';
import { button, field, stack, stats, table } from '../ui.js';

const ZODIAC = [
  ['Capricorn', [1, 19]], ['Aquarius', [2, 18]], ['Pisces', [3, 20]], ['Aries', [4, 19]],
  ['Taurus', [5, 20]], ['Gemini', [6, 20]], ['Cancer', [7, 22]], ['Leo', [8, 22]],
  ['Virgo', [9, 22]], ['Libra', [10, 22]], ['Scorpio', [11, 21]], ['Sagittarius', [12, 21]], ['Capricorn', [12, 31]],
];

function zodiacFor(m, d) {
  for (const [sign, [endM, endD]] of ZODIAC) {
    if (m < endM || (m === endM && d <= endD)) return sign;
  }
  return 'Capricorn';
}

export default {
  mount(root) {
    const today = new Date();
    const defaultDob = new Date(today.getFullYear() - 25, today.getMonth(), today.getDate());
    const dobIn = el('input', { class: 'input', type: 'date', value: formatDate(defaultDob), onInput: calc });
    const targetIn = el('input', { class: 'input', type: 'date', value: formatDate(today), onInput: calc });

    const statSlot = el('div');
    const mileSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function exactYmdDiff(start, end) {
      let y = end.getFullYear() - start.getFullYear();
      let m = end.getMonth() - start.getMonth();
      let d = end.getDate() - start.getDate();
      if (d < 0) {
        m -= 1;
        const prevDays = new Date(end.getFullYear(), end.getMonth(), 0).getDate();
        d += prevDays;
      }
      if (m < 0) {
        y -= 1;
        m += 12;
      }
      return { years: y, months: m, days: d };
    }

    function calc() {
      const dob = parseDateInput(dobIn.value);
      const ref = parseDateInput(targetIn.value);
      if (!dob || !ref) {
        statSlot.replaceChildren();
        mileSlot.replaceChildren();
        status.textContent = 'Select valid Birth Date and Reference Date.';
        status.className = 'tool-status';
        return;
      }
      if (dob > ref) {
        statSlot.replaceChildren();
        mileSlot.replaceChildren();
        status.textContent = 'Date of birth must be on or before the target date.';
        status.className = 'tool-status is-error';
        return;
      }

      const ymd = exactYmdDiff(dob, ref);
      const totalDays = Math.floor((ref.getTime() - dob.getTime()) / 86400000);
      const weeks = Math.floor(totalDays / 7);
      const nextBday = new Date(ref.getFullYear(), dob.getMonth(), dob.getDate());
      if (nextBday < ref || (nextBday.getTime() === ref.getTime())) {
        nextBday.setFullYear(nextBday.getFullYear() + 1);
      }
      const daysUntilBday = Math.ceil((nextBday.getTime() - ref.getTime()) / 86400000);
      const weekday = dob.toLocaleDateString('en-US', { weekday: 'long' });

      statSlot.replaceChildren(stats([
        ['Exact age', `${ymd.years} yrs, ${ymd.months} mos, ${ymd.days} days`],
        ['Total days lived', totalDays.toLocaleString('en-US')],
        ['Total weeks / hours', `${weeks.toLocaleString('en-US')} wks / ${(totalDays * 24).toLocaleString('en-US')} hrs`],
        ['Next birthday', `${daysUntilBday} days (${formatDate(nextBday)})`],
      ]));

      const milestones = [5000, 10000, 15000, 20000, 25000, 30000].map((d) => {
        const dt = new Date(dob.getTime() + d * 86400000);
        return [`${d.toLocaleString('en-US')} days`, formatDate(dt), dt <= ref ? 'Reached' : `${Math.ceil((dt - ref) / 86400000).toLocaleString('en-US')} days away`];
      });
      mileSlot.replaceChildren(table(['Milestone', 'Date', 'Status'], milestones));
      status.textContent = `Born on a ${weekday} (${zodiacFor(dob.getMonth() + 1, dob.getDate())}).`;
      status.className = 'tool-status is-ok';
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Date of birth', dobIn), field('Calculate age as of', targetIn)),
        el('div', { class: 'toolbar' }, button('Set target to today', () => { targetIn.value = formatDate(new Date()); calc(); }, { size: 'sm' }))),
      status,
      statSlot,
      mileSlot,
    ));

    calc();
  },
};
