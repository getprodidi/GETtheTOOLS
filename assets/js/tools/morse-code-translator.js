import { el } from '../lib/dom.js';
import { decodeMorse, encodeMorse, toNatoPhonetic } from '../lib/text-extra.js';
import { button, field, segmented, slider, stack, textTool, toast } from '../ui.js';

export default {
  mount(root, ctx) {
    const state = { mode: 'encode', wpm: 16, freq: 650 };
    let tool;
    let audioCtx = null;
    let playing = false;
    let stopTimer = null;

    const wpmSlider = slider({
      label: 'Speed (WPM)', min: 8, max: 30, step: 1, value: state.wpm,
      format: (v) => `${v} WPM`,
      onInput: (v) => { state.wpm = v; },
    });
    const freqSlider = slider({
      label: 'Tone frequency', min: 400, max: 900, step: 25, value: state.freq,
      format: (v) => `${v} Hz`,
      onInput: (v) => { state.freq = v; },
    });
    const playBtn = button('Play Morse audio', toggleAudio, { icon: 'play' });

    function stopAudio() {
      playing = false;
      if (stopTimer) {
        clearTimeout(stopTimer);
        stopTimer = null;
      }
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      playBtn.textContent = 'Play Morse audio';
    }

    function currentMorse() {
      if (state.mode === 'encode') return tool.output.value;
      if (state.mode === 'decode') return tool.input.value;
      return encodeMorse(tool.input.value);
    }

    function toggleAudio() {
      if (playing) {
        stopAudio();
        return;
      }
      const code = currentMorse().trim();
      if (!code || !/[.-]/.test(code)) {
        toast('Enter text or Morse code first to play audio.', 'info');
        return;
      }
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) {
        toast('Web Audio playback is unavailable in this browser.', 'error');
        return;
      }

      audioCtx = new AC();
      const unit = 1.2 / state.wpm;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = state.freq;
      gain.gain.setValueAtTime(0, audioCtx.currentTime);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();

      let t = audioCtx.currentTime + 0.04;
      for (const ch of code) {
        if (ch === '.') {
          gain.gain.setValueAtTime(0.25, t);
          t += unit;
          gain.gain.setValueAtTime(0, t);
          t += unit;
        } else if (ch === '-') {
          gain.gain.setValueAtTime(0.25, t);
          t += unit * 3;
          gain.gain.setValueAtTime(0, t);
          t += unit;
        } else if (ch === ' ') {
          t += unit * 2;
        } else if (ch === '/') {
          t += unit * 4;
        }
      }

      playing = true;
      playBtn.textContent = 'Stop audio';
      stopTimer = setTimeout(stopAudio, Math.ceil((t - audioCtx.currentTime + 0.08) * 1000));
    }

    tool = textTool({
      placeholder: 'Enter plain text or Morse symbols (. - /)',
      outputLabel: 'Morse code',
      filename: 'morse.txt',
      sample: () => (state.mode === 'decode' ? '.... . .-.. .-.. --- / .-- --- .-. .-.. -..' : 'Hello world SOS 2026'),
      options: () => el('div', { class: 'options' },
        segmented('morse-mode', [
          ['encode', 'Text to Morse'],
          ['decode', 'Morse to text'],
          ['nato', 'NATO phonetic'],
        ], state.mode, (v) => {
          state.mode = v;
          tool.setOutputLabel(v === 'encode' ? 'Morse code' : v === 'decode' ? 'Decoded text' : 'NATO phonetic');
          tool.run();
        }, { label: 'Mode' }),
        el('div', { class: 'grid-2' }, wpmSlider, freqSlider),
        el('div', { class: 'toolbar' }, playBtn)),
      transform(raw) {
        if (!raw.trim()) return '';
        if (state.mode === 'decode') return decodeMorse(raw);
        if (state.mode === 'nato') return toNatoPhonetic(raw);
        return encodeMorse(raw);
      },
    });

    ctx.onCleanup(stopAudio);
    root.append(stack(tool.el));
    if (ctx.text) tool.set(ctx.text);
  },
};
