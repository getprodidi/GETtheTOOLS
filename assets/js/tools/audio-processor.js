import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { processAudioChannels, summarizeAudio } from '../lib/media-dsp.js';
import { encodeWav } from '../lib/wav.js';
import { busy, button, checkbox, download, field, fileDrop, numberInput, select, slider, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let channels = null;
    let sampleRate = 44100;
    let stem = 'processed';
    let outUrl = '';

    const state = {
      gainDb: 0,
      normEnabled: false,
      normalizeDb: -1,
      fadeInSec: 0,
      fadeOutSec: 0,
      reverse: false,
      trimSilence: false,
      silenceDb: -45,
      channelMode: 'keep',
    };

    const gainSlider = slider({ label: 'Volume gain', min: -24, max: 24, step: 0.5, value: 0, format: (v) => `${v > 0 ? '+' : ''}${v} dB`, onInput: (v) => { state.gainDb = v; } });
    const normCheck = checkbox('Normalize peak level (auto gain)', false, (v) => { state.normEnabled = v; normSlider.hidden = !v; });
    const normSlider = slider({ label: 'Target peak', min: -12, max: 0, step: 0.5, value: -1, format: (v) => `${v} dBFS`, onInput: (v) => { state.normalizeDb = v; } });
    normSlider.hidden = true;
    const fadeIn = numberInput(0, { min: 0, max: 30, step: 0.1, onInput: () => { state.fadeInSec = Math.max(0, Number(fadeIn.value) || 0); } });
    const fadeOut = numberInput(0, { min: 0, max: 30, step: 0.1, onInput: () => { state.fadeOutSec = Math.max(0, Number(fadeOut.value) || 0); } });
    const chSel = select([
      ['keep', 'Keep original channels'],
      ['mono', 'Mix Stereo -> Mono'],
      ['stereo', 'Duplicate Mono -> Stereo'],
      ['left', 'Extract Left channel'],
      ['right', 'Extract Right channel'],
      ['swap', 'Swap L / R channels'],
    ], 'keep', (v) => { state.channelMode = v; });
    const revCheck = checkbox('Reverse audio backwards', false, (v) => { state.reverse = v; });
    const trimCheck = checkbox('Trim leading and trailing silence below -45 dBFS', false, (v) => { state.trimSilence = v; });

    const player = el('audio', { controls: true, style: { width: '100%' } });
    player.hidden = true;
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const exportBtn = button('Process and download WAV', runProcess, { variant: 'primary', icon: 'download' });
    exportBtn.disabled = true;

    async function load(file) {
      if (!file) return;
      stem = fileStem(file.name);
      status.textContent = 'Decoding audio buffer...';
      status.className = 'tool-status';
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      try {
        const decoded = await ac.decodeAudioData(await file.arrayBuffer());
        sampleRate = decoded.sampleRate;
        channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i).slice());
        const sum = summarizeAudio(channels, sampleRate);
        statSlot.replaceChildren(stats([
          ['Duration', `${sum.duration.toFixed(2)} s`],
          ['Channels', String(sum.channels)],
          ['Sample rate', `${sampleRate} Hz`],
          ['Source peak', `${sum.peakDb.toFixed(1)} dBFS`],
        ]));
        exportBtn.disabled = false;
        status.textContent = `Loaded ${file.name}. Configure adjustments and click Process.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        channels = null; exportBtn.disabled = true;
        status.textContent = err.message || 'Could not decode this audio file.';
        status.className = 'tool-status is-error';
      } finally {
        await ac.close().catch(() => {});
      }
    }

    async function runProcess() {
      if (!channels) return;
      await busy(exportBtn, async () => {
        const processed = processAudioChannels(channels, sampleRate, {
          gainDb: state.gainDb,
          normalizeDb: state.normEnabled ? state.normalizeDb : null,
          fadeInSec: state.fadeInSec,
          fadeOutSec: state.fadeOutSec,
          reverse: state.reverse,
          trimSilenceDb: state.trimSilence ? state.silenceDb : null,
          channelMode: state.channelMode,
        });
        const wavBuf = encodeWav(processed, sampleRate);
        const blob = new Blob([wavBuf], { type: 'audio/wav' });
        if (outUrl) URL.revokeObjectURL(outUrl);
        outUrl = URL.createObjectURL(blob);
        player.src = outUrl;
        player.hidden = false;
        download(blob, `${stem}-processed.wav`);
        const sum = summarizeAudio(processed, sampleRate);
        status.textContent = `Exported ${sum.duration.toFixed(2)} s (${sum.channels} ch, peak ${sum.peakDb.toFixed(1)} dBFS, ${formatBytes(blob.size)}).`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = fileDrop({ accept: 'audio/*', multiple: false, label: 'Drop an audio file to normalize, fade, reverse, trim silence, or change channels', onFiles: ([f]) => load(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Audio effects & channel tools'),
        gainSlider,
        normCheck,
        normSlider,
        el('div', { class: 'grid-3' }, field('Fade in (s)', fadeIn), field('Fade out (s)', fadeOut), field('Channels', chSel)),
        el('div', { class: 'grid-2' }, revCheck, trimCheck)),
      el('div', { class: 'toolbar' }, exportBtn),
      status,
      statSlot,
      player,
    ));

    if (ctx.files?.[0]) load(ctx.files[0]);
    return () => { if (outUrl) URL.revokeObjectURL(outUrl); };
  },
};
