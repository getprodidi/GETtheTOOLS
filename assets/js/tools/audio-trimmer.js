import { el } from '../lib/dom.js';
import { clamp, fileStem, formatBytes } from '../lib/format.js';
import { hms } from '../lib/time.js';
import { encodeWav } from '../lib/wav.js';
import { button, download, field, fileDrop, numberInput, slider, stack, toast } from '../ui.js';

export default {
  mount(root, ctx) {
    let audioCtx = null;
    let sourceNode = null;
    let buffer = null;
    let fileName = 'audio';
    let startSec = 0;
    let endSec = 0;
    let fadeSec = 0;
    let peaks = [];

    const canvas = el('canvas', { class: 'waveform', width: 900, height: 140, 'aria-label': 'Audio waveform' });
    const meta = el('p', { class: 'muted' });
    const selectionInfo = el('p', { class: 'tool-status' });
    const startInput = numberInput(0, { min: 0, step: 0.01, onInput: onTimeInput });
    const endInput = numberInput(0, { min: 0, step: 0.01, onInput: onTimeInput });
    const fadeSlider = slider({
      label: 'Fade in / out', min: 0, max: 2, step: 0.05, value: 0,
      format: (v) => `${v.toFixed(2)} s`,
      onInput: (v) => { fadeSec = v; },
    });
    const playBtn = button('Play selection', togglePlay, { icon: 'play' });
    const saveBtn = button('Download trimmed WAV', exportWav, { variant: 'primary', icon: 'download' });

    const workspace = stack(
      meta,
      canvas,
      el('p', { class: 'field__hint' }, 'Drag across the waveform to select a region, or type exact start and end times below.'),
      el('div', { class: 'grid-2' }, field('Start (seconds)', startInput), field('End (seconds)', endInput)),
      fadeSlider,
      selectionInfo,
      el('div', { class: 'toolbar' }, playBtn, saveBtn),
    );
    workspace.hidden = true;

    function stopPlayback() {
      if (sourceNode) {
        try { sourceNode.stop(); } catch { /* already stopped */ }
        sourceNode.disconnect();
        sourceNode = null;
      }
      playBtn.textContent = 'Play selection';
    }

    function computePeaks(audioBuffer, bins = 450) {
      const ch0 = audioBuffer.getChannelData(0);
      const step = Math.max(1, Math.floor(ch0.length / bins));
      const out = [];
      for (let i = 0; i < bins; i += 1) {
        const from = i * step;
        const to = Math.min(ch0.length, from + step);
        let max = 0;
        for (let j = from; j < to; j += 1) {
          const val = Math.abs(ch0[j]);
          if (val > max) max = val;
        }
        out.push(max);
      }
      return out;
    }

    function drawWaveform() {
      if (!buffer) return;
      const w = canvas.width;
      const h = canvas.height;
      const ctx2d = canvas.getContext('2d');
      ctx2d.clearRect(0, 0, w, h);

      const dur = buffer.duration || 1;
      const xStart = (startSec / dur) * w;
      const xEnd = (endSec / dur) * w;

      ctx2d.fillStyle = 'rgba(194, 65, 12, 0.14)';
      ctx2d.fillRect(xStart, 0, Math.max(2, xEnd - xStart), h);

      const barW = w / peaks.length;
      for (let i = 0; i < peaks.length; i += 1) {
        const x = i * barW;
        const inSel = x >= xStart && x <= xEnd;
        ctx2d.fillStyle = inSel ? '#c2410c' : '#9c9587';
        const amp = Math.max(2, peaks[i] * (h * 0.85));
        ctx2d.fillRect(x, (h - amp) / 2, Math.max(1, barW - 0.5), amp);
      }

      ctx2d.fillStyle = '#c2410c';
      ctx2d.fillRect(xStart, 0, 2, h);
      ctx2d.fillRect(Math.max(0, xEnd - 2), 0, 2, h);

      const len = Math.max(0, endSec - startSec);
      selectionInfo.textContent = `Selection: ${startSec.toFixed(2)}s to ${endSec.toFixed(2)}s (${len.toFixed(2)}s, ${hms(len)})`;
      saveBtn.disabled = len <= 0.01;
      playBtn.disabled = len <= 0.01;
    }

    function onTimeInput() {
      if (!buffer) return;
      const s = clamp(Number(startInput.value) || 0, 0, buffer.duration);
      const e = clamp(Number(endInput.value) || 0, 0, buffer.duration);
      startSec = Math.min(s, e);
      endSec = Math.max(s, e);
      drawWaveform();
    }

    let dragging = false;
    let anchorSec = 0;
    const secFromPointer = (event) => {
      const box = canvas.getBoundingClientRect();
      const ratio = clamp((event.clientX - box.left) / Math.max(1, box.width), 0, 1);
      return ratio * (buffer?.duration || 0);
    };
    canvas.addEventListener('pointerdown', (event) => {
      if (!buffer) return;
      canvas.setPointerCapture(event.pointerId);
      dragging = true;
      anchorSec = secFromPointer(event);
      startSec = anchorSec;
      endSec = anchorSec;
      startInput.value = startSec.toFixed(2);
      endInput.value = endSec.toFixed(2);
      drawWaveform();
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!dragging || !buffer) return;
      const cur = secFromPointer(event);
      startSec = Math.min(anchorSec, cur);
      endSec = Math.max(anchorSec, cur);
      startInput.value = startSec.toFixed(2);
      endInput.value = endSec.toFixed(2);
      drawWaveform();
    });
    canvas.addEventListener('pointerup', () => { dragging = false; });
    canvas.addEventListener('pointercancel', () => { dragging = false; });

    async function togglePlay() {
      if (!buffer) return;
      if (sourceNode) {
        stopPlayback();
        return;
      }
      audioCtx ??= new AudioContext();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      const duration = Math.max(0.01, endSec - startSec);
      const node = audioCtx.createBufferSource();
      node.buffer = buffer;
      node.connect(audioCtx.destination);
      node.onended = () => {
        if (sourceNode === node) stopPlayback();
      };
      sourceNode = node;
      playBtn.textContent = 'Stop';
      node.start(0, startSec, duration);
    }

    function exportWav() {
      if (!buffer) return;
      const sr = buffer.sampleRate;
      const startFrame = clamp(Math.floor(startSec * sr), 0, buffer.length - 1);
      const endFrame = clamp(Math.ceil(endSec * sr), startFrame + 1, buffer.length);
      const count = endFrame - startFrame;
      const fadeFrames = Math.min(Math.floor(fadeSec * sr), Math.floor(count / 2));

      const channels = [];
      for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
        const sliced = new Float32Array(buffer.getChannelData(ch).subarray(startFrame, endFrame));
        for (let i = 0; i < fadeFrames; i += 1) {
          const factor = i / Math.max(1, fadeFrames);
          sliced[i] *= factor;
          sliced[count - 1 - i] *= factor;
        }
        channels.push(sliced);
      }
      const wavBuffer = encodeWav(channels, sr);
      download(new Blob([wavBuffer], { type: 'audio/wav' }), `${fileStem(fileName)}-trimmed.wav`);
    }

    async function openFile(file) {
      stopPlayback();
      try {
        audioCtx ??= new AudioContext();
        const bytes = await file.arrayBuffer();
        buffer = await audioCtx.decodeAudioData(bytes);
        fileName = file.name;
        startSec = 0;
        endSec = buffer.duration;
        startInput.max = endInput.max = buffer.duration.toFixed(2);
        startInput.value = '0';
        endInput.value = buffer.duration.toFixed(2);
        peaks = computePeaks(buffer);
        meta.textContent = `${file.name}: ${buffer.duration.toFixed(2)} s · ${buffer.numberOfChannels} ${buffer.numberOfChannels === 1 ? 'channel' : 'channels'} · ${buffer.sampleRate} Hz · ${formatBytes(file.size)}`;
        workspace.hidden = false;
        drawWaveform();
      } catch {
        toast(`${file.name} could not be decoded as audio in this browser.`, 'error');
      }
    }

    const drop = fileDrop({
      accept: 'audio/*,.mp3,.wav,.ogg,.m4a,.flac,.webm',
      multiple: false,
      label: 'Drop an audio file here to trim',
      hint: 'Decodes MP3, WAV, OGG, M4A or FLAC in the browser and exports 16-bit PCM WAV.',
      buttonLabel: 'Choose an audio file',
      onFiles: ([file]) => openFile(file),
    });

    root.append(stack(drop.el, workspace));
    ctx.onCleanup(() => {
      stopPlayback();
      audioCtx?.close();
    });
    if (ctx.files.length) openFile(ctx.files[0]);
  },
};
