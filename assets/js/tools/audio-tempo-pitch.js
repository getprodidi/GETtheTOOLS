import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { pitchShiftWsola, wsolaTimeScale } from '../lib/wave3.js';
import { encodeWav } from '../lib/wav.js';
import { busy, button, download, fileDrop, segmented, slider, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let channels = null;
    let sampleRate = 44100;
    let stem = 'wsola';
    let mode = 'tempo';
    let tempo = 1.0;
    let semitones = 0;
    let previewUrl = '';

    const modeSeg = segmented('atp-mode', [
      ['tempo', 'Change Tempo (Keep Pitch)'],
      ['pitch', 'Shift Pitch (Keep Length)'],
    ], mode, (v) => {
      mode = v;
      tempoSlider.hidden = v !== 'tempo';
      pitchSlider.hidden = v !== 'pitch';
      updateStats();
    }, { label: 'WSOLA mode' });

    const tempoSlider = slider({
      label: 'Tempo multiplier (pitch preserved)', min: 0.5, max: 2.0, step: 0.05, value: 1.0,
      format: (v) => `${v.toFixed(2)}x`,
      onInput: (v) => { tempo = v; updateStats(); },
    });
    const pitchSlider = slider({
      label: 'Pitch shift (duration preserved)', min: -12, max: 12, step: 0.5, value: 0,
      format: (v) => `${v >= 0 ? '+' : ''}${v} semitones`,
      onInput: (v) => { semitones = v; updateStats(); },
    });
    pitchSlider.hidden = true;

    const statSlot = el('div');
    const player = el('audio', { controls: true, hidden: true, style: { width: '100%' } });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open an audio file to stretch tempo without chipmunk pitch, or shift pitch without changing length.');
    const renderBtn = button('Process WSOLA & download WAV', processWav, { variant: 'primary', icon: 'download' });
    renderBtn.disabled = true;

    function updateStats() {
      if (!channels) return;
      const origSec = channels[0].length / sampleRate;
      const estSec = mode === 'tempo' ? origSec / tempo : origSec;
      statSlot.replaceChildren(stats([
        ['Original duration', `${origSec.toFixed(2)} s`],
        ['Target duration', `${estSec.toFixed(2)} s`],
        ['Pitch change', mode === 'pitch' ? `${semitones >= 0 ? '+' : ''}${semitones} st` : '0 st (preserved)'],
        ['Sample rate', `${sampleRate} Hz`],
      ]));
    }

    async function loadFile(file) {
      if (!file) return;
      stem = fileStem(file.name);
      status.textContent = 'Decoding audio...';
      status.className = 'tool-status';
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      try {
        const dec = await ac.decodeAudioData(await file.arrayBuffer());
        sampleRate = dec.sampleRate;
        channels = Array.from({ length: dec.numberOfChannels }, (_, i) => dec.getChannelData(i).slice());
        updateStats();
        renderBtn.disabled = false;
        status.textContent = `Loaded ${file.name}. Adjust sliders and process WAV.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        channels = null; renderBtn.disabled = true;
        status.textContent = err.message || 'Could not decode audio file.';
        status.className = 'tool-status is-error';
      } finally {
        ac.close().catch(() => {});
      }
    }

    async function processWav() {
      if (!channels) return;
      await busy(renderBtn, async () => {
        await new Promise((r) => setTimeout(r, 15));
        const processed = channels.map((ch) => (mode === 'tempo'
          ? wsolaTimeScale(ch, tempo, sampleRate)
          : pitchShiftWsola(ch, semitones, sampleRate)));
        const wavBuf = encodeWav(processed, sampleRate);
        const blob = new Blob([wavBuf], { type: 'audio/wav' });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(blob);
        player.src = previewUrl;
        player.hidden = false;
        download(blob, `${stem}-${mode}.wav`);
        status.textContent = `Exported ${formatBytes(blob.size)} WAV (${(processed[0].length / sampleRate).toFixed(2)} s).`;
        status.className = 'tool-status is-ok';
      });
    }

    root.append(stack(
      fileDrop({ accept: 'audio/*,.wav,.mp3,.ogg,.m4a,.flac', label: 'Drop an audio file', onFiles: ([f]) => f && loadFile(f) }).el,
      el('div', { class: 'options' }, modeSeg, tempoSlider, pitchSlider, el('div', { class: 'toolbar' }, renderBtn)),
      status,
      statSlot,
      player,
    ));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
  },
};
