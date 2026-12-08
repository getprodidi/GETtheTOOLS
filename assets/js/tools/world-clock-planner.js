import { el } from '../lib/dom.js';
import { ZONES, localZone, localZoneLabel, offsetLabel, zoneTimes } from '../lib/time.js';
import { button, copyWithToast, field, select, slider, stack, stats, table } from '../ui.js';

function pad2(n) {
  return String(n).padStart(2, '0');
}

function defaultCities() {
  const base = [localZone, 'UTC', 'America/New_York', 'Europe/London', 'Asia/Tokyo'];
  const uniq = [...new Set(base)];
  return uniq.map((z) => {
    const found = ZONES.find(([zone]) => zone === z);
    return found || [z, z === localZone ? localZoneLabel : z];
  });
}

export default {
  mount(root) {
    const now = new Date();
    let dateStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    let halfHour = now.getHours() * 2 + (now.getMinutes() >= 30 ? 1 : 0);
    let selectedCities = defaultCities();

    const dateIn = el('input', {
      class: 'input', type: 'date', value: dateStr, 'aria-label': 'Meeting date',
      onInput: () => { if (dateIn.value) { dateStr = dateIn.value; render(); } },
    });
    const hourSlider = slider({
      label: 'Reference time (local)', min: 0, max: 47, step: 1, value: halfHour,
      format: (v) => `${pad2(Math.floor(v / 2))}:${v % 2 ? '30' : '00'}`,
      onInput: (v) => { halfHour = v; render(); },
    });

    const addSelect = select(ZONES, ZONES[0][0]);
    const addBtn = button('Add city', () => {
      const zone = addSelect.value;
      if (selectedCities.some(([z]) => z === zone)) return;
      const entry = ZONES.find(([z]) => z === zone);
      if (entry) {
        selectedCities.push(entry);
        render();
      }
    }, { icon: 'plus' });

    const statsSlot = el('div');
    const tableSlot = el('div');
    let latestRows = [];

    function referenceDate() {
      const [y, m, d] = dateStr.split('-').map(Number);
      const hr = Math.floor(halfHour / 2);
      const min = halfHour % 2 ? 30 : 0;
      return new Date(y, (m || 1) - 1, d || 1, hr, min, 0);
    }

    function render() {
      const instant = referenceDate();
      const times = zoneTimes(instant, selectedCities);
      let workingCount = 0;

      latestRows = times.map((item) => {
        const hour = Number((item.time || '00:00').split(':')[0]);
        const isWork = !item.error && hour >= 9 && hour < 17;
        if (isWork) workingCount += 1;
        return { ...item, isWork };
      });

      statsSlot.replaceChildren(stats([
        ['Cities tracked', String(selectedCities.length)],
        ['In 09:00 to 17:00 window', `${workingCount} of ${selectedCities.length}`],
      ]));

      tableSlot.replaceChildren(table(['City', 'Local time', 'Day & date', 'UTC offset', 'Work hours', ''], latestRows.map((row) => [
        el('div', null, el('strong', null, row.label), el('div', { class: 'field__hint' }, row.zone)),
        el('code', null, row.time || '--:--'),
        row.error ? 'Unknown' : `${row.weekday}, ${row.day} ${row.month}`,
        row.error ? '' : offsetLabel(row.offset),
        row.isWork ? el('span', { class: 'clock-work' }, '09:00 - 17:00') : el('span', { class: 'muted' }, 'Outside 9-5'),
        button('', () => {
          if (selectedCities.length <= 1) return;
          selectedCities = selectedCities.filter(([z]) => z !== row.zone);
          render();
        }, { size: 'sm', icon: 'trash', title: 'Remove city', 'aria-label': `Remove ${row.label}`, disabled: selectedCities.length <= 1 }),
      ])));
    }

    function setToNow() {
      const current = new Date();
      dateStr = `${current.getFullYear()}-${pad2(current.getMonth() + 1)}-${pad2(current.getDate())}`;
      halfHour = current.getHours() * 2 + (current.getMinutes() >= 30 ? 1 : 0);
      dateIn.value = dateStr;
      hourSlider.querySelector('input').value = String(halfHour);
      hourSlider.querySelector('output').textContent = `${pad2(Math.floor(halfHour / 2))}:${halfHour % 2 ? '30' : '00'}`;
      render();
    }

    function copySummary() {
      const lines = latestRows.map((r) => `${r.label} (${r.zone}): ${r.time} ${r.weekday}, ${r.day} ${r.month} (${offsetLabel(r.offset)})`);
      copyWithToast(lines.join('\n'));
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' },
          field('Date', dateIn),
          field('Add a time zone', el('div', { class: 'row' }, addSelect, addBtn))),
        hourSlider,
        el('div', { class: 'toolbar' },
          button('Jump to now', setToNow, { icon: 'clock' }),
          button('Copy meeting times', copySummary, { icon: 'copy' }))),
      statsSlot,
      tableSlot,
    ));
    render();
  },
};
