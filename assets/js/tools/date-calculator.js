import { el } from '../lib/dom.js';
import { dateDifference, formatDate, parseDateInput, relativeTime, weekdaysBetween } from '../lib/time.js';
import { button, checkbox, copyField, field, notice, numberInput, segmented, stack } from '../ui.js';

function addMonthsClamped(date, deltaMonths) {
  const targetMonth = date.getMonth() + deltaMonths;
  const year = date.getFullYear() + Math.floor(targetMonth / 12);
  const month = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(date.getDate(), lastDay));
}

export default {
  mount(root) {
    const today = new Date();
    const nextMonth = addMonthsClamped(today, 1);
    let mode = 'between';
    let includeEnd = false;
    let direction = 'add';

    const startInput = el('input', { class: 'input', type: 'date', value: formatDate(today), onInput: render });
    const endInput = el('input', { class: 'input', type: 'date', value: formatDate(nextMonth), onInput: render });
    const includeBox = checkbox('Include end date (+1 day)', false, (on) => { includeEnd = on; render(); });

    const baseInput = el('input', { class: 'input', type: 'date', value: formatDate(today), onInput: render });
    const yearsInput = numberInput(0, { min: 0, max: 500, step: 1, onInput: render });
    const monthsInput = numberInput(0, { min: 0, max: 1200, step: 1, onInput: render });
    const weeksInput = numberInput(0, { min: 0, max: 5000, step: 1, onInput: render });
    const daysInput = numberInput(30, { min: 0, max: 100000, step: 1, onInput: render });

    const betweenPanel = stack(
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' }, field('Start date', startInput), button('Set to today', () => { startInput.value = formatDate(new Date()); render(); }, { size: 'sm' })),
        el('div', { class: 'stack' }, field('End date', endInput), button('Set to today', () => { endInput.value = formatDate(new Date()); render(); }, { size: 'sm' }))),
      includeBox);

    const shiftPanel = stack(
      el('div', { class: 'row', style: { alignItems: 'end' } },
        field('Start date', baseInput),
        button('Today', () => { baseInput.value = formatDate(new Date()); render(); }, { size: 'sm' }),
        segmented('date-dir', [['add', 'Add'], ['sub', 'Subtract']], direction, (v) => { direction = v; render(); }, { label: 'Operation' })),
      el('div', { class: 'grid-2' },
        field('Years', yearsInput),
        field('Months', monthsInput),
        field('Weeks', weeksInput),
        field('Days', daysInput)));

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const noteSlot = el('div');
    const results = stack();

    function renderBetween() {
      const from = parseDateInput(startInput.value);
      const to = parseDateInput(endInput.value);
      if (!from || !to) {
        status.textContent = 'Pick both a start date and an end date.';
        status.className = 'tool-status is-error';
        results.replaceChildren();
        return;
      }
      status.textContent = '';
      status.className = 'tool-status';

      let effectiveTo = to;
      if (includeEnd) {
        effectiveTo = new Date(to.getFullYear(), to.getMonth(), to.getDate() + (to >= from ? 1 : -1));
      }
      const diff = dateDifference(from, effectiveTo);
      const earlier = diff.negative ? effectiveTo : from;
      const later = diff.negative ? from : effectiveTo;
      const counts = weekdaysBetween(earlier, later);
      const weekdays = counts[1] + counts[2] + counts[3] + counts[4] + counts[5];
      const weekends = counts[0] + counts[6];
      const absDays = Math.abs(diff.totalDays);
      const fullWeeks = Math.floor(absDays / 7);
      const remDays = absDays % 7;

      if (diff.negative) {
        noteSlot.append(notice('The end date is earlier than the start date; showing the span between them.', 'info'));
      }

      const parts = [];
      if (diff.years) parts.push(`${diff.years} ${diff.years === 1 ? 'year' : 'years'}`);
      if (diff.months) parts.push(`${diff.months} ${diff.months === 1 ? 'month' : 'months'}`);
      parts.push(`${diff.days} ${diff.days === 1 ? 'day' : 'days'}`);

      const fCalendar = copyField('Calendar difference');
      fCalendar.set(parts.join(', '));
      const fDays = copyField('Total days');
      fDays.set(`${absDays.toLocaleString('en-US')} days (${fullWeeks.toLocaleString('en-US')} weeks, ${remDays} days)`);
      const fWork = copyField('Weekdays and weekends');
      fWork.set(`${weekdays.toLocaleString('en-US')} weekdays (Mon–Fri), ${weekends.toLocaleString('en-US')} weekend days`);
      const fHours = copyField('Hours / minutes');
      fHours.set(`${Math.abs(diff.hours).toLocaleString('en-US')} hours (${Math.abs(diff.minutes).toLocaleString('en-US')} minutes)`);

      results.replaceChildren(fCalendar.el, fDays.el, fWork.el, fHours.el);
    }

    function renderShift() {
      const base = parseDateInput(baseInput.value);
      if (!base) {
        status.textContent = 'Pick a start date.';
        status.className = 'tool-status is-error';
        results.replaceChildren();
        return;
      }
      status.textContent = '';
      status.className = 'tool-status';
      const sign = direction === 'sub' ? -1 : 1;
      const years = Math.round(Number(yearsInput.value) || 0);
      const months = Math.round(Number(monthsInput.value) || 0);
      const weeks = Math.round(Number(weeksInput.value) || 0);
      const days = Math.round(Number(daysInput.value) || 0);

      let result = addMonthsClamped(base, sign * (years * 12 + months));
      result = new Date(result.getFullYear(), result.getMonth(), result.getDate() + sign * (weeks * 7 + days));

      const readable = new Intl.DateTimeFormat('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      }).format(result);

      const fReadable = copyField('Resulting date');
      fReadable.set(readable);
      const fIso = copyField('ISO date');
      fIso.set(formatDate(result));
      const fRel = copyField('Relative to today');
      const todayMid = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
      fRel.set(result.getTime() === todayMid.getTime() ? 'Today' : relativeTime(result, todayMid));

      results.replaceChildren(fReadable.el, fIso.el, fRel.el);
    }

    function render() {
      betweenPanel.hidden = mode !== 'between';
      shiftPanel.hidden = mode !== 'shift';
      noteSlot.replaceChildren();
      if (mode === 'between') renderBetween();
      else renderShift();
    }

    root.append(stack(
      segmented('date-mode', [['between', 'Between two dates'], ['shift', 'Add or subtract']], mode, (v) => {
        mode = v;
        render();
      }, { label: 'Mode' }),
      betweenPanel,
      shiftPanel,
      status,
      noteSlot,
      results,
    ));
    render();
  },
};
