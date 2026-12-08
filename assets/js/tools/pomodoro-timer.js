import { el } from '../lib/dom.js';
import { clamp } from '../lib/format.js';
import { button, checkbox, field, numberInput, segmented, stack, stats } from '../ui.js';

const MODES = { focus: 'Focus', short: 'Short break', long: 'Long break' };

export default {
  mount(root, ctx) {
    const baseTitle = document.title;
    const durations = { focus: 25, short: 5, long: 15 };
    let mode = 'focus';
    let remainingSec = durations.focus * 60;
    let running = false;
    let timerId = null;
    let completedFocus = 0;
    let playChime = true;

    const display = el('div', { class: 'timer-display', 'aria-live': 'off' });
    const modeNote = el('p', { class: 'muted' });
    const statsSlot = el('div');

    const focusIn = numberInput(durations.focus, { min: 1, max: 120, step: 1, onInput: () => updateDur('focus', focusIn) });
    const shortIn = numberInput(durations.short, { min: 1, max: 60, step: 1, onInput: () => updateDur('short', shortIn) });
    const longIn = numberInput(durations.long, { min: 1, max: 90, step: 1, onInput: () => updateDur('long', longIn) });
    const chimeCheck = checkbox('Play Web Audio chime when session ends', playChime, (on) => { playChime = on; });

    const startBtn = button('Start', toggleRun, { variant: 'primary', icon: 'play' });
    const resetBtn = button('Reset', resetTimer, { icon: 'refresh' });
    const skipBtn = button('Next session', nextSession, { icon: 'arrowRight' });

    const modeSeg = segmented('pomo-mode', [
      ['focus', 'Focus'],
      ['short', 'Short break'],
      ['long', 'Long break'],
    ], mode, (m) => switchMode(m), { label: 'Session type' });

    function formatClock(sec) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    function ringBell() {
      if (!playChime) return;
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      try {
        const ac = new AC();
        const now = ac.currentTime;
        [523.25, 659.25].forEach((freq, idx) => {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.001, now + idx * 0.18);
          gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.18 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.18 + 0.45);
          osc.connect(gain);
          gain.connect(ac.destination);
          osc.start(now + idx * 0.18);
          osc.stop(now + idx * 0.18 + 0.48);
        });
        setTimeout(() => ac.close().catch(() => {}), 900);
      } catch {
        // Audio playback may be blocked prior to user interaction.
      }
    }

    function paint() {
      const clock = formatClock(remainingSec);
      display.textContent = clock;
      modeNote.textContent = `${MODES[mode]} (${durations[mode]} min)${running ? ' · Running' : ''}`;
      startBtn.textContent = running ? 'Pause' : 'Start';
      if (running) document.title = `${clock} ${MODES[mode]} | GETtheTOOLS`;
      else document.title = baseTitle;
      statsSlot.replaceChildren(stats([
        ['Completed focus sprints', String(completedFocus)],
        ['Current mode', MODES[mode]],
      ]));
    }

    function stopInterval() {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      running = false;
    }

    function switchMode(next) {
      stopInterval();
      mode = next;
      modeSeg.querySelectorAll('input').forEach((r) => { r.checked = r.value === next; });
      remainingSec = durations[next] * 60;
      paint();
    }

    function updateDur(key, input) {
      durations[key] = clamp(Math.round(Number(input.value) || durations[key]), 1, 120);
      if (!running && mode === key) {
        remainingSec = durations[key] * 60;
        paint();
      }
    }

    function toggleRun() {
      if (running) {
        stopInterval();
        paint();
        return;
      }
      running = true;
      paint();
      timerId = setInterval(() => {
        remainingSec -= 1;
        if (remainingSec <= 0) {
          stopInterval();
          if (mode === 'focus') completedFocus += 1;
          ringBell();
          switchMode(mode === 'focus' ? (completedFocus % 4 === 0 ? 'long' : 'short') : 'focus');
          return;
        }
        paint();
      }, 1000);
    }

    function resetTimer() {
      stopInterval();
      remainingSec = durations[mode] * 60;
      paint();
    }

    function nextSession() {
      stopInterval();
      if (mode === 'focus') {
        completedFocus += 1;
        switchMode(completedFocus % 4 === 0 ? 'long' : 'short');
      } else {
        switchMode('focus');
      }
    }

    ctx.onCleanup(() => {
      stopInterval();
      document.title = baseTitle;
    });

    root.append(stack(
      modeSeg,
      el('div', { class: 'panel stack' },
        modeNote,
        display,
        el('div', { class: 'toolbar' }, startBtn, resetBtn, skipBtn)),
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Durations (minutes)'),
        el('div', { class: 'grid-3' },
          field('Focus', focusIn),
          field('Short break', shortIn),
          field('Long break', longIn)),
        chimeCheck),
      statsSlot,
    ));
    paint();
  },
};
