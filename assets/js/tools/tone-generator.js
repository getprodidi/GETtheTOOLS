import { el, qs } from '../lib/dom.js';
import { clamp } from '../lib/format.js';
import { WAVES, encodeWav, tone } from '../lib/wav.js';
import { button, download, field, numberInput, segmented, slider, stack } from '../ui.js';

const PRESETS = [
  ['100 Hz', 100],
  ['261.63 Hz (C4)', 261.63],
  ['440 Hz (A4)', 440],
  ['1000 Hz', 1000],
  ['4000 Hz', 4000],
];

export default {
  mount(root, ctx) {
    const state = { freq: 440, wave: 'sine', volume: 0.3, seconds: 2 };
    let audioCtx = null;
    let osc = null;
    let gain = null;
    let playing = false;

    const freqInput = numberInput(state.freq, {
      min: 20, max: 20000, step: 'any',
      onInput: () => {
        const v = clamp(Number(freqInput.value) || 440, 20, 20000);
        state.freq = v;
        qs('input', freqSlider).value = String(clamp(v, 20, 4000));
        qs('output', freqSlider).textContent = `${Math.round(clamp(v, 20, 4000))} Hz`;
        syncAudio();
      },
    });
    const freqSlider = slider({
      label: 'Frequency slider (20 to 4,000 Hz)', min: 20, max: 4000, step: 1, value: state.freq,
      format: (v) => `${v} Hz`,
      onInput: (v) => {
        state.freq = v;
        freqInput.value = String(v);
        syncAudio();
      },
    });
    const volumeSlider = slider({
      label: 'Volume', min: 0, max: 100, step: 1, value: Math.round(state.volume * 100),
      format: (v) => `${v}%`,
      onInput: (v) => {
        state.volume = v / 100;
        drawWave();
        syncAudio();
      },
    });
    const durationInput = numberInput(state.seconds, {
      min: 0.2, max: 30, step: 0.1,
      onInput: () => { state.seconds = clamp(Number(durationInput.value) || 2, 0.2, 30); },
    });

    const canvas = el('canvas', { class: 'waveform', width: 720, height: 120, 'aria-label': 'Waveform shape' });
    const playBtn = button('Play tone', togglePlay, { variant: 'primary', icon: 'play' });
    const saveBtn = button('Download WAV', saveWav, { icon: 'download' });

    function drawWave() {
      const w = canvas.width;
      const h = canvas.height;
      const ctx2d = canvas.getContext('2d');
      ctx2d.clearRect(0, 0, w, h);

      ctx2d.strokeStyle = 'rgba(107, 102, 92, 0.28)';
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(0, h / 2);
      ctx2d.lineTo(w, h / 2);
      ctx2d.stroke();

      const shape = WAVES[state.wave] ?? WAVES.sine;
      const cycles = 2;
      const amp = (h * 0.4) * Math.max(0.08, state.volume);
      ctx2d.strokeStyle = '#c2410c';
      ctx2d.lineWidth = 2.5;
      ctx2d.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const phase = (x / w) * cycles;
        const y = h / 2 - shape(phase) * amp;
        if (x === 0) ctx2d.moveTo(x, y);
        else ctx2d.lineTo(x, y);
      }
      ctx2d.stroke();
    }

    function syncAudio() {
      if (!playing || !audioCtx || !osc || !gain) return;
      const now = audioCtx.currentTime;
      osc.type = state.wave;
      osc.frequency.setTargetAtTime(state.freq, now, 0.01);
      gain.gain.setTargetAtTime(state.volume * 0.5, now, 0.015);
    }

    function stopPlay() {
      playing = false;
      if (osc && audioCtx && gain) {
        const now = audioCtx.currentTime;
        gain.gain.setTargetAtTime(0.0001, now, 0.01);
        const node = osc;
        setTimeout(() => {
          try { node.stop(); node.disconnect(); } catch { /* ignore */ }
        }, 40);
      }
      osc = null;
      gain = null;
      playBtn.textContent = 'Play tone';
    }

    async function togglePlay() {
      if (playing) {
        stopPlay();
        return;
      }
      audioCtx ??= new AudioContext();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      const now = audioCtx.currentTime;
      osc = audioCtx.createOscillator();
      gain = audioCtx.createGain();
      osc.type = state.wave;
      osc.frequency.setValueAtTime(state.freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(state.volume * 0.5, now + 0.02);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      playing = true;
      playBtn.textContent = 'Stop';
    }

    function saveWav() {
      const sampleRate = 44100;
      const samples = tone({
        frequency: state.freq,
        seconds: state.seconds,
        sampleRate,
        wave: state.wave,
        volume: state.volume,
      });
      const buf = encodeWav([samples], sampleRate);
      download(new Blob([buf], { type: 'audio/wav' }), `tone-${Math.round(state.freq)}hz-${state.wave}.wav`);
    }

    const presetBar = el('div', { class: 'toolbar' },
      el('span', { class: 'field__label' }, 'Quick pitches:'),
      ...PRESETS.map(([label, hz]) => button(label, () => {
        state.freq = hz;
        freqInput.value = String(hz);
        qs('input', freqSlider).value = String(clamp(hz, 20, 4000));
        qs('output', freqSlider).textContent = `${Math.round(clamp(hz, 20, 4000))} Hz`;
        syncAudio();
      }, { size: 'sm' })));

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Frequency (20 to 20,000 Hz)', freqInput),
        field('WAV export duration (seconds)', durationInput)),
      freqSlider,
      presetBar,
      segmented('tone-wave', [
        ['sine', 'Sine'], ['square', 'Square'], ['triangle', 'Triangle'], ['sawtooth', 'Sawtooth'],
      ], state.wave, (v) => {
        state.wave = v;
        drawWave();
        syncAudio();
      }, { label: 'Waveform' }),
      volumeSlider,
      canvas,
      el('div', { class: 'toolbar' }, playBtn, saveBtn),
    ));

    drawWave();
    ctx.onCleanup(() => {
      stopPlay();
      audioCtx?.close();
    });
  },
};
