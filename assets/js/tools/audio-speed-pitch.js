import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { resampleLinear } from '../lib/media-dsp.js';
import { encodeWav } from '../lib/wav.js';
import { busy, button, download, field, fileDrop, slider, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let channels = null;
    let sampleRate = 44100;
    let stem = 'speed';
    let rate = 1.0;
    let previewUrl = '';

    const rateSlider = slider({
      label: 'Tape speed / pitch ratio', min: 0.25, max: 3, step: 0.05, value: 1,
      format: (v) => {
        const semi = 12 * Math.log2(v);
        return `${v.toFixed(2)}x (${semi >= 0 ? '+' : ''}${semi.toFixed(1)} st)`;
      },
      onInput: (v) => { rate = v; updateEstimates(); },
    });

    const statSlot = el('div');
    const player = el('audio', { controls: true, style: { width: '100%' } });
    player.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const renderBtn = button('Render and download WAV', renderWav, { variant: 'primary', icon: 'download' });
    renderBtn.disabled = true;

    function updateEstimates() {
      if (!channels) return;
      const origSec = channels[0].length / sampleRate;
      const newSec = origSec / rate;
      const semi = 12 * Math.log2(rate);
      statSlot.replaceChildren(stats([
        ['Original length', `${origSec.toFixed(2)} s`],
        ['New length', `${newSec.toFixed(2)} s`],
        ['Pitch shift', `${semi >= 0 ? '+' : ''}${semi.toFixed(1)} semitones`],
        ['Sample rate', `${sampleRate} Hz`],
      ]));
    }

    async function load(file) {
      if (!file) return;
      stem = fileStem(file.name);
      status.textContent = 'Decoding audio...';
      status.className = 'tool-status';
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      try {
        const decoded = await ac.decodeAudioData(await file.arrayBuffer());
        sampleRate = decoded.sampleRate;
        channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i).slice());
        updateEstimates();
        renderBtn.disabled = false;
        status.textContent = `Loaded ${file.name}. Adjust ratio and render WAV.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        channels = null; renderBtn.disabled = true;
        status.textContent = err.message || 'Could not decode audio file.';
        status.className = 'tool-status is-error';
      } finally {
        await ac.close().catch(() => {});
      }
    }

    async function renderWav() {
      if (!channels) return;
      await busy(renderBtn, async () => {
        const resampled = resampleLinear(channels, rate);
        const wav = encodeWav(resampled, sampleRate);
        const blob = new Blob([wav], { type: 'audio/wav' });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(blob);
        player.src = previewUrl;
        player.hidden = false;
        download(blob, `${stem}-${rate.toFixed(2)}x.wav`);
        status.textContent = `Saved ${rate.toFixed(2)}x WAV (${formatBytes(blob.size)}).`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = fileDrop({ accept: 'audio/*', multiple: false, label: 'Drop an audio file to change tape speed and pitch', onFiles: ([f]) => load(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Speed & semitone scale'), rateSlider,
        el('div', { class: 'toolbar', style: { marginTop: '8px' } },
          button('0.5x (-1 octave)', () => { rate = 0.5; rateSlider.querySelector('input').value = '0.5'; rateSlider.querySelector('output').textContent = '0.50x (-12.0 st)'; updateEstimates(); }, { size: 'sm' }),
          button('1.25x', () => { rate = 1.25; rateSlider.querySelector('input').value = '1.25'; rateSlider.querySelector('output').textContent = '1.25x (+3.9 st)'; updateEstimates(); }, { size: 'sm' }),
          button('2.0x (+1 octave)', () => { rate = 2; rateSlider.querySelector('input').value = '2'; rateSlider.querySelector('output').textContent = '2.00x (+12.0 st)'; updateEstimates(); }, { size: 'sm' }))),
      el('div', { class: 'toolbar' }, renderBtn),
      status,
      statSlot,
      player,
    ));

    if (ctx.files?.[0]) load(ctx.files[0]);
    return () => { if (previewUrl) URL.revokeObjectURL(previewUrl); };
  },
};
