import { el } from '../lib/dom.js';
import { button, checkbox, field, notice, numberInput, stack } from '../ui.js';

const pad = (value) => String(value).padStart(2, '0');
const PRESETS = [1, 3, 5, 10, 15, 25, 45];

function clock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export default {
  mount(root, ctx) {
    let totalMs = 5 * 60000;
    let remainingMs = totalMs;
    let running = false;
    let finished = false;
    let endAt = 0;
    let tickId = null;
    let audioCtx = null;
    let beepOn = true;

    const minutesInput = numberInput(5, { min: 0, max: 600, step: 1, onInput: readDuration });
    const secondsInput = numberInput(0, { min: 0, max: 59, step: 1, onInput: readDuration });
    const display = el('div', { class: 'timer-display', 'aria-live': 'off' }, '05:00');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Ready');
    const finishSlot = el('div');
    const startButton = button('Start', toggle, { variant: 'primary' });
    const resetButton = button('Reset', reset, { icon: 'refresh' });

    const beepBox = checkbox('Beep when the timer ends', true, (on) => {
      beepOn = on;
      if (on) unlockAudio();
    });

    function readInputs() {
      const minutes = Math.max(0, Math.floor(Number(minutesInput.value) || 0));
      const seconds = Math.max(0, Math.floor(Number(secondsInput.value) || 0));
      return (minutes * 60 + seconds) * 1000;
    }

    function setInputsDisabled(disabled) {
      minutesInput.disabled = disabled;
      secondsInput.disabled = disabled;
    }

    function paint() {
      display.textContent = clock(remainingMs);
      if (running) {
        status.textContent = 'Running';
        status.className = 'tool-status';
      } else if (finished) {
        status.textContent = 'Time is up.';
        status.className = 'tool-status is-ok';
      } else if (remainingMs < totalMs && remainingMs > 0) {
        status.textContent = 'Paused';
        status.className = 'tool-status';
      } else {
        status.textContent = 'Ready';
        status.className = 'tool-status';
      }
      startButton.textContent = running ? 'Pause' : (remainingMs < totalMs && remainingMs > 0 ? 'Resume' : 'Start');
    }

    function readDuration() {
      if (running) return;
      finished = false;
      finishSlot.replaceChildren();
      totalMs = remainingMs = readInputs();
      paint();
    }

    function unlockAudio() {
      if (!beepOn) return;
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return;
      try {
        audioCtx ??= new Audio();
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      } catch {
        audioCtx = null;
      }
    }

    function beep() {
      if (!beepOn) return;
      if (!audioCtx) {
        finishSlot.append(notice('This browser did not allow the beep. The display is the alarm.', 'warn'));
        return;
      }
      const now = audioCtx.currentTime;
      [0, 0.3, 0.6].forEach((offset) => {
        const oscillator = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.25, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);
        oscillator.connect(gain);
        gain.connect(audioCtx.destination);
        oscillator.start(now + offset);
        oscillator.stop(now + offset + 0.24);
      });
    }

    function tick() {
      remainingMs = Math.max(0, endAt - performance.now());
      if (remainingMs <= 0) {
        finish();
        return;
      }
      paint();
    }

    function finish() {
      if (tickId) clearInterval(tickId);
      tickId = null;
      running = false;
      finished = true;
      remainingMs = 0;
      setInputsDisabled(false);
      finishSlot.replaceChildren(notice('Time is up.', 'ok'));
      beep();
      paint();
    }

    function toggle() {
      if (running) {
        remainingMs = Math.max(0, endAt - performance.now());
        if (tickId) clearInterval(tickId);
        tickId = null;
        running = false;
        setInputsDisabled(false);
        paint();
        return;
      }

      if (remainingMs <= 0) {
        totalMs = remainingMs = readInputs();
        finished = false;
        finishSlot.replaceChildren();
      }
      if (remainingMs <= 0) {
        status.textContent = 'Set a time above zero.';
        status.className = 'tool-status is-error';
        return;
      }

      unlockAudio();
      running = true;
      finished = false;
      endAt = performance.now() + remainingMs;
      tickId = setInterval(tick, 100);
      setInputsDisabled(true);
      paint();
    }

    function reset() {
      if (tickId) clearInterval(tickId);
      tickId = null;
      running = false;
      finished = false;
      finishSlot.replaceChildren();
      setInputsDisabled(false);
      totalMs = remainingMs = readInputs();
      paint();
    }

    ctx.onCleanup(() => {
      if (tickId) clearInterval(tickId);
      audioCtx?.close().catch(() => {});
    });

    root.append(stack(
      el('div', { class: 'panel stack' },
        display,
        status,
        el('div', { class: 'toolbar' }, startButton, resetButton)),
      el('div', { class: 'grid-2' },
        field('Minutes', minutesInput),
        field('Seconds', secondsInput)),
      el('div', { class: 'toolbar' },
        el('span', { class: 'field__label' }, 'Presets:'),
        ...PRESETS.map((minutes) => button(`${minutes} min`, () => {
          if (tickId) clearInterval(tickId);
          tickId = null;
          running = false;
          finished = false;
          setInputsDisabled(false);
          minutesInput.value = String(minutes);
          secondsInput.value = '0';
          totalMs = remainingMs = readInputs();
          finishSlot.replaceChildren();
          paint();
        }, { size: 'sm' }))),
      beepBox,
      finishSlot,
      notice('The timer recomputes the time left from the clock, so a slow background tab does not make it drift. Nothing rings after the page is closed.', 'info'),
    ));
    paint();
  },
};
