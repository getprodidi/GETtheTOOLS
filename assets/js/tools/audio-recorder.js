import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { hms } from '../lib/time.js';
import { encodeWav } from '../lib/wav.js';
import { busy, button, download, notice, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    const supported = Boolean(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder);
    let stream = null;
    let recorder = null;
    let chunks = [];
    let audioCtx = null;
    let analyser = null;
    let rafId = null;
    let timerId = null;
    let elapsedSec = 0;
    let recordedBlob = null;
    let audioUrl = '';

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, supported ? 'Click Start recording to request microphone access.' : '');
    const warnSlot = el('div');
    const meterCanvas = el('canvas', { class: 'waveform', width: 640, height: 80, 'aria-label': 'Live microphone input level' });
    const player = el('audio', { controls: true, hidden: true, style: { width: '100%' } });

    const startBtn = button('Start recording', start, { variant: 'primary', icon: 'mic' });
    const pauseBtn = button('Pause', togglePause);
    const stopBtn = button('Stop recording', stop, { icon: 'stop' });
    const saveRawBtn = button('Download original audio', () => recordedBlob && download(recordedBlob, `recording.${extFor(recordedBlob.type)}`), { icon: 'download' });
    const saveWavBtn = button('Export WAV', exportWav, { icon: 'download' });
    pauseBtn.disabled = true;
    stopBtn.disabled = true;
    saveRawBtn.disabled = true;
    saveWavBtn.disabled = true;

    const extFor = (mime = '') => (mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm');

    function drawIdleMeter() {
      const c = meterCanvas.getContext('2d');
      c.clearRect(0, 0, meterCanvas.width, meterCanvas.height);
      c.fillStyle = '#857e70';
      c.fillRect(0, meterCanvas.height / 2 - 1, meterCanvas.width, 2);
    }

    function drawLiveMeter() {
      if (!analyser) return;
      const data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteTimeDomainData(data);
      const c = meterCanvas.getContext('2d');
      const w = meterCanvas.width;
      const h = meterCanvas.height;
      c.clearRect(0, 0, w, h);
      c.strokeStyle = '#c2410c';
      c.lineWidth = 2;
      c.beginPath();
      const step = w / data.length;
      for (let i = 0; i < data.length; i += 1) {
        const y = (data[i] / 255) * h;
        if (i === 0) c.moveTo(0, y);
        else c.lineTo(i * step, y);
      }
      c.stroke();
      rafId = requestAnimationFrame(drawLiveMeter);
    }

    function cleanupCapture() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (timerId) { clearInterval(timerId); timerId = null; }
      stream?.getTracks().forEach((tr) => tr.stop());
      stream = null;
      analyser = null;
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
    }

    async function start() {
      warnSlot.replaceChildren();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        warnSlot.replaceChildren(notice(`Microphone access was denied or no microphone was found (${err.message || err.name}).`, 'error'));
        return;
      }

      chunks = [];
      recordedBlob = null;
      elapsedSec = 0;
      player.hidden = true;
      saveRawBtn.disabled = true;
      saveWavBtn.disabled = true;

      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
        .find((m) => globalThis.MediaRecorder.isTypeSupported?.(m)) || '';
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      recorder.onstop = () => {
        cleanupCapture();
        drawIdleMeter();
        recordedBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        audioUrl = URL.createObjectURL(recordedBlob);
        player.src = audioUrl;
        player.hidden = false;
        startBtn.disabled = false;
        pauseBtn.disabled = true;
        pauseBtn.textContent = 'Pause';
        stopBtn.disabled = true;
        saveRawBtn.disabled = false;
        saveWavBtn.disabled = false;
        status.textContent = `Recorded ${hms(elapsedSec)} (${formatBytes(recordedBlob.size)}).`;
      };

      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (AC) {
        audioCtx = new AC();
        const src = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        drawLiveMeter();
      }

      recorder.start(250);
      startBtn.disabled = true;
      pauseBtn.disabled = false;
      stopBtn.disabled = false;
      status.textContent = `Recording… ${hms(elapsedSec)}`;
      timerId = setInterval(() => {
        if (recorder?.state === 'recording') {
          elapsedSec += 1;
          status.textContent = `Recording… ${hms(elapsedSec)}`;
        }
      }, 1000);
    }

    function togglePause() {
      if (!recorder) return;
      if (recorder.state === 'recording') {
        recorder.pause();
        pauseBtn.textContent = 'Resume';
        status.textContent = `Paused at ${hms(elapsedSec)}.`;
      } else if (recorder.state === 'paused') {
        recorder.resume();
        pauseBtn.textContent = 'Pause';
        status.textContent = `Recording… ${hms(elapsedSec)}`;
      }
    }

    function stop() {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    }

    async function exportWav() {
      if (!recordedBlob) return;
      await busy(saveWavBtn, async () => {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) throw new Error('Web Audio decoding is unavailable in this browser.');
        const decoder = new AC();
        try {
          const decoded = await decoder.decodeAudioData(await recordedBlob.arrayBuffer());
          const channels = Array.from({ length: decoded.numberOfChannels }, (_, c) => decoded.getChannelData(c));
          const wavBytes = encodeWav(channels, decoded.sampleRate);
          download(new Blob([wavBytes], { type: 'audio/wav' }), 'recording.wav');
        } finally {
          await decoder.close();
        }
      });
    }

    if (!supported) {
      startBtn.disabled = true;
      warnSlot.replaceChildren(notice('Audio recording requires navigator.mediaDevices.getUserMedia and MediaRecorder in this browser.', 'warn'));
    }

    ctx.onCleanup(() => {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      cleanupCapture();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    });

    drawIdleMeter();
    root.append(stack(
      warnSlot,
      meterCanvas,
      el('div', { class: 'toolbar' }, startBtn, pauseBtn, stopBtn),
      status,
      player,
      el('div', { class: 'toolbar' }, saveRawBtn, saveWavBtn),
    ));
  },
};
