import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { concatAudio } from '../lib/media-dsp.js';
import { encodeWav } from '../lib/wav.js';
import { busy, button, download, field, fileDrop, numberInput, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    const clips = [];
    let gapSec = 0;
    let fadeSec = 0.25;
    let outUrl = '';

    const gapIn = numberInput(gapSec, { min: 0, max: 10, step: 0.1, onInput: () => { gapSec = Math.max(0, Number(gapIn.value) || 0); } });
    const fadeIn = numberInput(fadeSec, { min: 0, max: 5, step: 0.05, onInput: () => { fadeSec = Math.max(0, Number(fadeIn.value) || 0); } });
    const listSlot = el('div', { class: 'file-list' });
    const player = el('audio', { controls: true, style: { width: '100%' } });
    player.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const mergeBtn = button('Merge clips to WAV', mergeClips, { variant: 'primary', icon: 'download' });
    const clearBtn = button('Clear list', () => { clips.length = 0; paintList(); });
    mergeBtn.disabled = clearBtn.disabled = true;

    function paintList() {
      mergeBtn.disabled = clips.length < 2;
      clearBtn.disabled = !clips.length;
      listSlot.replaceChildren(...clips.map((c, idx) => (
        el('div', { class: 'file-row' },
          el('div', { class: 'file-row__name' }, `${idx + 1}. ${c.name}`),
          el('div', { class: 'file-row__meta' }, `${c.duration.toFixed(2)} s · ${c.sampleRate} Hz`),
          el('div', { class: 'row' },
            button('Up', () => { if (idx > 0) { [clips[idx - 1], clips[idx]] = [clips[idx], clips[idx - 1]]; paintList(); } }, { size: 'sm', disabled: idx === 0 }),
            button('Remove', () => { clips.splice(idx, 1); paintList(); }, { size: 'sm' })))
      )));
    }

    async function addFiles(files) {
      status.textContent = 'Decoding clips...';
      status.className = 'tool-status';
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      try {
        for (const f of files) {
          const decoded = await ac.decodeAudioData(await f.arrayBuffer());
          const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i).slice());
          clips.push({ name: f.name, duration: decoded.duration, sampleRate: decoded.sampleRate, channels });
        }
        paintList();
        status.textContent = `${clips.length} clips queued.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message || 'One of the audio clips could not be decoded.';
        status.className = 'tool-status is-error';
      } finally {
        await ac.close().catch(() => {});
      }
    }

    async function mergeClips() {
      if (clips.length < 2) return;
      await busy(mergeBtn, async () => {
        const targetRate = clips[0].sampleRate;
        const merged = concatAudio(clips.map((c) => c.channels), targetRate, { gapSeconds: gapSec, crossfadeSeconds: fadeSec });
        const blob = new Blob([encodeWav(merged, targetRate)], { type: 'audio/wav' });
        if (outUrl) URL.revokeObjectURL(outUrl);
        outUrl = URL.createObjectURL(blob);
        player.src = outUrl;
        player.hidden = false;
        download(blob, 'joined-audio.wav');
        const dur = (merged[0].length / targetRate).toFixed(2);
        status.textContent = `Merged ${clips.length} clips into ${dur} s WAV (${formatBytes(blob.size)}).`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = fileDrop({ accept: 'audio/*', multiple: true, label: 'Drop 2 or more audio files to merge in sequence', onFiles: addFiles });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Transition options'),
        el('div', { class: 'grid-2' }, field('Silence gap between clips (s)', gapIn), field('Crossfade when gap = 0 (s)', fadeIn))),
      listSlot,
      el('div', { class: 'toolbar' }, mergeBtn, clearBtn),
      status,
      player,
    ));

    if (ctx.files?.length) addFiles(ctx.files);
    return () => { if (outUrl) URL.revokeObjectURL(outUrl); };
  },
};
