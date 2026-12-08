import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { summarizeAudio } from '../lib/media-dsp.js';
import { canvasToBlob } from '../lib/imaging.js';
import { button, colorInput, download, field, fileDrop, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let channels = null;
    let sampleRate = 44100;
    let stem = 'waveform';
    let waveColor = '#f5f5f5';
    let bgColor = '#0f172a';
    let audioUrl = '';

    const player = el('audio', { controls: true, style: { width: '100%' } });
    player.hidden = true;
    const canvas = el('canvas', { class: 'preview-canvas', width: 900, height: 240 });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    stage.hidden = true;
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    const wavePick = colorInput(waveColor, ({ text, valid }) => { if (valid) { waveColor = text; drawWave(); } });
    const bgPick = colorInput(bgColor, ({ text, valid }) => { if (valid) { bgColor = text; drawWave(); } });
    const saveBtn = button('Download waveform PNG', async () => {
      if (!channels) return;
      download(await canvasToBlob(canvas, 'image/png', 1), `${stem}-waveform.png`);
    }, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    function drawWave() {
      if (!channels) return;
      const W = 900, H = 240;
      canvas.width = W; canvas.height = H;
      const c = canvas.getContext('2d');
      c.fillStyle = bgColor;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = 'rgba(255,255,255,0.12)';
      c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();

      const data = channels[0];
      const step = Math.max(1, Math.floor(data.length / W));
      c.fillStyle = waveColor;
      for (let x = 0; x < W; x += 1) {
        const start = x * step;
        const end = Math.min(data.length, start + step);
        let min = 0, max = 0;
        for (let i = start; i < end; i += 1) {
          if (data[i] < min) min = data[i];
          if (data[i] > max) max = data[i];
        }
        const top = ((1 - max) / 2) * H;
        const bot = ((1 - min) / 2) * H;
        c.fillRect(x, top, 1, Math.max(1, bot - top));
      }
      stage.hidden = false;
      saveBtn.disabled = false;
    }

    async function load(file) {
      if (!file) return;
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      audioUrl = URL.createObjectURL(file);
      player.src = audioUrl;
      player.hidden = false;
      stem = fileStem(file.name);
      status.textContent = 'Decoding audio waveform...';
      status.className = 'tool-status';
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      try {
        const decoded = await ac.decodeAudioData(await file.arrayBuffer());
        sampleRate = decoded.sampleRate;
        channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i).slice());
        const sum = summarizeAudio(channels, sampleRate);
        statSlot.replaceChildren(stats([
          ['Duration', `${sum.duration.toFixed(2)} s`],
          ['Sample rate', `${sampleRate.toLocaleString('en-US')} Hz`],
          ['Channels', sum.channels === 1 ? 'Mono (1)' : sum.channels === 2 ? 'Stereo (2)' : String(sum.channels)],
          ['Peak / RMS', `${Number.isFinite(sum.peakDb) ? sum.peakDb.toFixed(1) : '-inf'} / ${Number.isFinite(sum.rmsDb) ? sum.rmsDb.toFixed(1) : '-inf'} dBFS`],
          ['File size', formatBytes(file.size)],
        ]));
        drawWave();
        status.textContent = `Decoded ${file.name} (${decoded.length.toLocaleString('en-US')} frames).`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        channels = null; stage.hidden = true; saveBtn.disabled = true;
        status.textContent = err.message || 'This audio format could not be decoded by your browser.';
        status.className = 'tool-status is-error';
      } finally {
        await ac.close().catch(() => {});
      }
    }

    const drop = fileDrop({ accept: 'audio/*,.mp3,.wav,.ogg,.m4a,.flac', multiple: false, label: 'Drop an audio file to inspect metadata & waveform', onFiles: ([f]) => load(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Waveform colors'),
        el('div', { class: 'grid-2' }, field('Waveform color', wavePick.el), field('Background color', bgPick.el))),
      el('div', { class: 'toolbar' }, saveBtn),
      status,
      player,
      statSlot,
      stage,
    ));

    if (ctx.files?.[0]) load(ctx.files[0]);
    return () => { if (audioUrl) URL.revokeObjectURL(audioUrl); };
  },
};
