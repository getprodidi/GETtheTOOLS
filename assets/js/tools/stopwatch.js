import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { button, downloadText, stack, table } from '../ui.js';

function formatElapsed(ms) {
  const safe = Math.max(0, ms);
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const cs = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export default {
  mount(root) {
    let running = false;
    let startAt = 0;
    let accumulated = 0;
    let lastLapTotal = 0;
    let rafId = 0;
    const laps = [];

    const display = el('div', { class: 'timer-display', 'aria-live': 'off' }, '00:00.00');
    const toggleBtn = button('Start', toggle, { variant: 'primary' });
    const lapBtn = button('Lap', recordLap);
    const resetBtn = button('Reset', resetAll, { icon: 'refresh' });
    const csvBtn = button('Export laps CSV', exportLaps, { icon: 'download' });
    const lapSlot = el('div');

    function currentMs() {
      return accumulated + (running ? performance.now() - startAt : 0);
    }

    function tick() {
      display.textContent = formatElapsed(currentMs());
      if (running) rafId = requestAnimationFrame(tick);
    }

    function syncButtons() {
      toggleBtn.textContent = running ? 'Pause' : accumulated > 0 ? 'Resume' : 'Start';
      lapBtn.disabled = !running && accumulated === 0;
      resetBtn.disabled = !running && accumulated === 0 && !laps.length;
      csvBtn.disabled = !laps.length;
    }

    function toggle() {
      if (running) {
        accumulated += performance.now() - startAt;
        running = false;
        cancelAnimationFrame(rafId);
        display.textContent = formatElapsed(accumulated);
      } else {
        startAt = performance.now();
        running = true;
        rafId = requestAnimationFrame(tick);
      }
      syncButtons();
    }

    function recordLap() {
      const total = currentMs();
      if (total <= 0) return;
      const split = total - lastLapTotal;
      lastLapTotal = total;
      laps.unshift({ num: laps.length + 1, split: formatElapsed(split), total: formatElapsed(total) });
      paintLaps();
      syncButtons();
    }

    function resetAll() {
      running = false;
      cancelAnimationFrame(rafId);
      accumulated = 0;
      lastLapTotal = 0;
      laps.length = 0;
      display.textContent = '00:00.00';
      paintLaps();
      syncButtons();
    }

    function paintLaps() {
      lapSlot.replaceChildren(laps.length
        ? table(['Lap #', 'Split duration', 'Total elapsed'], laps.map((l) => [String(l.num), l.split, l.total]))
        : el('p', { class: 'muted' }, 'Press Start, then Lap to capture split times.'));
    }

    function exportLaps() {
      if (!laps.length) return;
      downloadText(toCSV(['Lap', 'Split', 'Total'], laps.map((l) => [l.num, l.split, l.total])), 'stopwatch-laps.csv', 'text/csv;charset=utf-8');
    }

    root.append(stack(
      el('div', { class: 'options', style: { textAlign: 'center' } }, display),
      el('div', { class: 'toolbar' }, toggleBtn, lapBtn, resetBtn, csvBtn),
      lapSlot,
    ));

    syncButtons();
    paintLaps();
    return () => cancelAnimationFrame(rafId);
  },
};
