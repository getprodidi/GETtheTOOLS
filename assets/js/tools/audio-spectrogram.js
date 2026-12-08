import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { fftInPlace } from '../lib/media-dsp.js';
import { canvasToBlob } from '../lib/imaging.js';
import { button, download, field, fileDrop, select, stack, stats } from '../ui.js';

function magmaPalette(t) {
  const x = Math.max(0, Math.min(1, t));
  const r = Math.round(255 * Math.min(1, Math.max(0, x * 2.1 - 0.15)));
  const g = Math.round(255 * Math.min(1, Math.max(0, (x - 0.42) * 1.9)));
  const b = Math.round(255 * (x < 0.5 ? x * 1.4 : Math.max(0.2, 1.3 - x)));
  return [r, g, b];
}

export default {
  mount(root, ctx) {
    let monoData = null;
    let sampleRate = 44100;
    let stem = 'spectrogram';

    const fftSel = select([['512', '512 (fast time resolution)'], ['1024', '1024 (balanced)'], ['2048', '2048 (sharp frequency resolution)']], '1024', drawSpec);
    const canvas = el('canvas', { class: 'preview-canvas', width: 840, height: 320 });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    stage.hidden = true;
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const saveBtn = button('Download spectrogram PNG', async () => monoData && download(await canvasToBlob(canvas, 'image/png', 1), `${stem}-spectrogram.png`), { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    function drawSpec() {
      if (!monoData) return;
      const fftSize = Number(fftSel.value) || 1024;
      const half = fftSize >> 1;
      const cols = Math.min(480, Math.max(16, Math.floor(monoData.length / (fftSize >> 1))));
      const hop = Math.max(1, Math.floor((monoData.length - fftSize) / Math.max(1, cols)));

      const W = 840, H = 320;
      canvas.width = W; canvas.height = H;
      const c = canvas.getContext('2d');
      const img = c.createImageData(cols, half);
      const re = new Float32Array(fftSize);
      const im = new Float32Array(fftSize);
      const hann = Float32Array.from({ length: fftSize }, (_, i) => 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1))));

      let peakBin = 0;
      let peakEnergy = -1;

      for (let col = 0; col < cols; col += 1) {
        const start = Math.min(Math.max(0, monoData.length - fftSize), col * hop);
        for (let i = 0; i < fftSize; i += 1) {
          re[i] = (monoData[start + i] || 0) * hann[i];
          im[i] = 0;
        }
        fftInPlace(re, im);

        for (let bin = 0; bin < half; bin += 1) {
          const mag = Math.hypot(re[bin], im[bin]) / fftSize;
          if (bin > 1 && mag > peakEnergy) { peakEnergy = mag; peakBin = bin; }
          const db = 20 * Math.log10(Math.max(1e-6, mag));
          const norm = Math.max(0, Math.min(1, (db + 90) / 80));
          const [r, g, b] = magmaPalette(norm);
          const py = half - 1 - bin;
          const idx = (py * cols + col) * 4;
          img.data[idx] = r; img.data[idx + 1] = g; img.data[idx + 2] = b; img.data[idx + 3] = 255;
        }
      }

      const off = document.createElement('canvas'); off.width = cols; off.height = half;
      off.getContext('2d').putImageData(img, 0, 0);
      c.drawImage(off, 0, 0, W, H);

      const nyquist = sampleRate / 2;
      const domHz = (peakBin * nyquist) / half;
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.font = '12px monospace';
      c.fillText(`${Math.round(nyquist)} Hz`, 8, 16);
      c.fillText('0 Hz', 8, H - 8);

      statSlot.replaceChildren(stats([
        ['Peak frequency', `${domHz.toFixed(1)} Hz`],
        ['Nyquist ceiling', `${Math.round(nyquist).toLocaleString('en-US')} Hz`],
        ['FFT window', `${fftSize} samples`],
      ]));
      stage.hidden = false;
      saveBtn.disabled = false;
    }

    async function load(file) {
      if (!file) return;
      stem = fileStem(file.name);
      status.textContent = 'Running STFT frequency analysis...';
      status.className = 'tool-status';
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      try {
        const decoded = await ac.decodeAudioData(await file.arrayBuffer());
        sampleRate = decoded.sampleRate;
        const ch0 = decoded.getChannelData(0);
        if (decoded.numberOfChannels > 1) {
          const ch1 = decoded.getChannelData(1);
          monoData = Float32Array.from({ length: ch0.length }, (_, i) => (ch0[i] + ch1[i]) * 0.5);
        } else {
          monoData = ch0.slice();
        }
        drawSpec();
        status.textContent = `Analyzed ${file.name} (${decoded.duration.toFixed(2)} s).`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        monoData = null; stage.hidden = true; saveBtn.disabled = true;
        status.textContent = err.message || 'Could not decode audio file.';
        status.className = 'tool-status is-error';
      } finally {
        await ac.close().catch(() => {});
      }
    }

    const drop = fileDrop({ accept: 'audio/*', multiple: false, label: 'Drop an audio file to compute its FFT spectrogram', onFiles: ([f]) => load(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Spectrogram resolution'), field('FFT size', fftSel)),
      el('div', { class: 'toolbar' }, saveBtn),
      status,
      statSlot,
      stage,
    ));
    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
