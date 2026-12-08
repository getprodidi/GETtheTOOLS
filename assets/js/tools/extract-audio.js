import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { processAudioChannels, summarizeAudio } from '../lib/media-dsp.js';
import { encodeWav } from '../lib/wav.js';
import { busy, button, download, field, fileDrop, numberInput, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let channels = null;
    let sampleRate = 44100;
    let stem = 'soundtrack';
    let outUrl = '';

    const startIn = numberInput(0, { min: 0, step: 0.1 });
    const endIn = numberInput(0, { min: 0, step: 0.1 });
    const fadeIn = numberInput(0, { min: 0, max: 10, step: 0.1 });
    const fadeOut = numberInput(0, { min: 0, max: 10, step: 0.1 });

    const player = el('audio', { controls: true, style: { width: '100%' } });
    player.hidden = true;
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const saveBtn = button('Extract & download WAV', exportWav, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    async function load(file) {
      if (!file) return;
      stem = fileStem(file.name);
      status.textContent = 'Decoding soundtrack from video...';
      status.className = 'tool-status';
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      try {
        const decoded = await ac.decodeAudioData(await file.arrayBuffer());
        sampleRate = decoded.sampleRate;
        channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i).slice());
        startIn.value = '0';
        endIn.value = decoded.duration.toFixed(2);
        endIn.max = decoded.duration.toFixed(2);
        const sum = summarizeAudio(channels, sampleRate);
        statSlot.replaceChildren(stats([
          ['Source video', file.name],
          ['Duration', `${sum.duration.toFixed(2)} s`],
          ['Audio channels', String(sum.channels)],
          ['Sample rate', `${sampleRate} Hz`],
        ]));
        saveBtn.disabled = false;
        status.textContent = 'Decoded soundtrack cleanly. Adjust optional trim/fades and export WAV.';
        status.className = 'tool-status is-ok';
      } catch (err) {
        channels = null; saveBtn.disabled = true;
        status.textContent = err.message || 'No decodable audio track found in this video.';
        status.className = 'tool-status is-error';
      } finally {
        await ac.close().catch(() => {});
      }
    }

    async function exportWav() {
      if (!channels) return;
      await busy(saveBtn, async () => {
        const totalSec = channels[0].length / sampleRate;
        const s0 = Math.max(0, Math.min(totalSec, Number(startIn.value) || 0));
        const s1 = Math.max(s0 + 0.05, Math.min(totalSec, Number(endIn.value) || totalSec));
        const i0 = Math.floor(s0 * sampleRate);
        const i1 = Math.min(channels[0].length, Math.ceil(s1 * sampleRate));
        const sliced = channels.map((ch) => ch.subarray(i0, i1));
        const processed = processAudioChannels(sliced, sampleRate, {
          fadeInSec: Math.max(0, Number(fadeIn.value) || 0),
          fadeOutSec: Math.max(0, Number(fadeOut.value) || 0),
        });
        const blob = new Blob([encodeWav(processed, sampleRate)], { type: 'audio/wav' });
        if (outUrl) URL.revokeObjectURL(outUrl);
        outUrl = URL.createObjectURL(blob);
        player.src = outUrl;
        player.hidden = false;
        download(blob, `${stem}-audio.wav`);
        status.textContent = `Extracted ${(processed[0].length / sampleRate).toFixed(2)} s WAV (${formatBytes(blob.size)}).`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = fileDrop({ accept: 'video/*,.mp4,.webm,.mov,.mkv', multiple: false, label: 'Drop a video file to extract its audio track as WAV', onFiles: ([f]) => load(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Optional trim & fade'),
        el('div', { class: 'grid-2' }, field('Start (seconds)', startIn), field('End (seconds)', endIn)),
        el('div', { class: 'grid-2' }, field('Fade in (s)', fadeIn), field('Fade out (s)', fadeOut))),
      el('div', { class: 'toolbar' }, saveBtn),
      status,
      statSlot,
      player,
    ));

    if (ctx.files?.[0]) load(ctx.files[0]);
    return () => { if (outUrl) URL.revokeObjectURL(outUrl); };
  },
};
