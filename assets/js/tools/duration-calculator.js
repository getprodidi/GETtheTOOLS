import { el } from '../lib/dom.js';
import { clockLabel, hms } from '../lib/time.js';
import { button, checkbox, copyField, field, notice, numberInput, segmented, select, stack } from '../ui.js';

function parseClock(value) {
  const parts = String(value || '').split(':').map(Number);
  if (parts.length < 2 || parts.some(Number.isNaN)) return null;
  return parts[0] * 3600 + parts[1] * 60 + (parts[2] ?? 0);
}

export default {
  mount(root) {
    let mode = 'between';
    let nextDay = false;
    const rows = [
      { sign: 1, h: 1, m: 30, s: 0 },
      { sign: 1, h: 0, m: 45, s: 20 },
    ];

    const startTime = el('input', { class: 'input', type: 'time', step: '1', value: '09:00:00', onInput: render });
    const endTime = el('input', { class: 'input', type: 'time', step: '1', value: '17:30:00', onInput: render });
    const nextDayBox = checkbox('Ends on the next day (+24 hours)', false, (on) => { nextDay = on; render(); });

    const betweenPanel = stack(
      el('div', { class: 'grid-2' }, field('Start time', startTime), field('End time', endTime)),
      nextDayBox);

    const rowsHost = el('div', { class: 'stack' });
    const addPanel = stack(
      rowsHost,
      el('div', { class: 'toolbar' },
        button('Add duration', () => { rows.push({ sign: 1, h: 0, m: 15, s: 0 }); paintRows(); render(); }, { size: 'sm', icon: 'plus' }),
        button('Reset', () => { rows.splice(0, rows.length, { sign: 1, h: 0, m: 0, s: 0 }); paintRows(); render(); }, { size: 'sm' })));

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const noteSlot = el('div');
    const output = stack();

    function paintRows() {
      rowsHost.replaceChildren(...rows.map((item, index) => {
        const signSel = select([['1', '+ Add'], ['-1', '− Subtract']], String(item.sign), (v) => {
          item.sign = Number(v);
          render();
        });
        const hIn = numberInput(item.h, { min: 0, step: 1, 'aria-label': 'Hours', onInput: () => { item.h = Math.max(0, Number(hIn.value) || 0); render(); } });
        const mIn = numberInput(item.m, { min: 0, step: 1, 'aria-label': 'Minutes', onInput: () => { item.m = Math.max(0, Number(mIn.value) || 0); render(); } });
        const sIn = numberInput(item.s, { min: 0, step: 1, 'aria-label': 'Seconds', onInput: () => { item.s = Math.max(0, Number(sIn.value) || 0); render(); } });
        const del = button('', () => {
          if (rows.length <= 1) return;
          rows.splice(index, 1);
          paintRows();
          render();
        }, { size: 'sm', icon: 'trash', title: 'Remove row', 'aria-label': `Remove row ${index + 1}`, disabled: rows.length <= 1 });

        return el('div', { class: 'row', style: { alignItems: 'end' } },
          field('Op', signSel),
          field('Hours', hIn),
          field('Minutes', mIn),
          field('Seconds', sIn),
          del);
      }));
    }

    function showTotals(totalSeconds) {
      const neg = totalSeconds < 0;
      const abs = Math.abs(totalSeconds);
      const prefix = neg ? '−' : '';
      const fHms = copyField('HH:MM:SS');
      fHms.set(hms(totalSeconds));
      const fClock = copyField('Hours, minutes, seconds');
      fClock.set(`${prefix}${clockLabel(abs)}`);
      const fHours = copyField('Decimal hours');
      fHours.set(`${(totalSeconds / 3600).toFixed(4).replace(/\.?0+$/, '')} hours`);
      const fMins = copyField('Total minutes');
      fMins.set(`${(totalSeconds / 60).toFixed(2).replace(/\.?0+$/, '')} minutes`);
      const fSecs = copyField('Total seconds');
      fSecs.set(`${totalSeconds.toLocaleString('en-US')} seconds`);
      output.replaceChildren(fHms.el, fClock.el, fHours.el, fMins.el, fSecs.el);
    }

    function render() {
      betweenPanel.hidden = mode !== 'between';
      addPanel.hidden = mode !== 'add';
      noteSlot.replaceChildren();

      if (mode === 'between') {
        const s = parseClock(startTime.value);
        const e = parseClock(endTime.value);
        if (s === null || e === null) {
          status.textContent = 'Enter both a start time and an end time.';
          status.className = 'tool-status is-error';
          output.replaceChildren();
          return;
        }
        status.textContent = '';
        status.className = 'tool-status';
        let diff = e - s + (nextDay ? 86400 : 0);
        if (diff < 0) {
          noteSlot.append(notice('End time is earlier than start time. Check "Ends on the next day" if it crosses midnight.', 'info'));
        }
        showTotals(diff);
      } else {
        status.textContent = '';
        status.className = 'tool-status';
        const total = rows.reduce((sum, item) => sum + item.sign * (item.h * 3600 + item.m * 60 + item.s), 0);
        showTotals(total);
      }
    }

    root.append(stack(
      segmented('duration-mode', [['between', 'Between two times'], ['add', 'Add or subtract durations']], mode, (v) => {
        mode = v;
        render();
      }, { label: 'Mode' }),
      betweenPanel,
      addPanel,
      status,
      noteSlot,
      output,
    ));
    paintRows();
    render();
  },
};
