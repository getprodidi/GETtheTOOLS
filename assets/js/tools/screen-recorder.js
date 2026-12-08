import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { hms } from '../lib/time.js';
import { button, checkbox, download, notice, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    const supported = Boolean(navigator.mediaDevices?.getDisplayMedia && globalThis.MediaRecorder);
    let includeMic = false;
    let displayStream = null;
    let micStream = null;
    let mixedAudioCtx = null;
    let recorder = null;
    let chunks = [];
    let recordedBlob = null;
    let videoUrl = '';
    let elapsedSec = 0;
    let timerId = null;

    const preview = el('video', { muted: true, autoplay: true, playsinline: true, hidden: true, style: { width: '100%', maxHeight: '360px', borderRadius: 'var(--r-s)', background: '#000' } });
    const playback = el('video', { controls: true, playsinline: true, hidden: true, style: { width: '100%', maxHeight: '360px', borderRadius: 'var(--r-s)', background: '#000' } });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, supported ? 'Choose Start screen capture to pick a tab, window, or display.' : '');
    const warnSlot = el('div');

    const micCheck = checkbox('Include microphone narration', false, (on) => { includeMic = on; });
    const startBtn = button('Start screen capture', start, { variant: 'primary', icon: 'screen' });
    const pauseBtn = button('Pause', togglePause);
    const stopBtn = button('Stop capture', stop, { icon: 'stop' });
    const saveBtn = button('Download video', () => recordedBlob && download(recordedBlob, `screen-recording.${recordedBlob.type.includes('mp4') ? 'mp4' : 'webm'}`), { icon: 'download' });
    pauseBtn.disabled = true;
    stopBtn.disabled = true;
    saveBtn.disabled = true;

    function stopStreams() {
      if (timerId) { clearInterval(timerId); timerId = null; }
      displayStream?.getTracks().forEach((tr) => tr.stop());
      micStream?.getTracks().forEach((tr) => tr.stop());
      displayStream = null;
      micStream = null;
      preview.srcObject = null;
      preview.hidden = true;
      if (mixedAudioCtx) {
        mixedAudioCtx.close().catch(() => {});
        mixedAudioCtx = null;
      }
    }

    async function start() {
      warnSlot.replaceChildren();
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      } catch (err) {
        warnSlot.replaceChildren(notice(`Screen capture was cancelled or blocked (${err.message || err.name}).`, 'warn'));
        return;
      }

      const tracks = [...displayStream.getVideoTracks()];
      const audioTracks = [...displayStream.getAudioTracks()];
      if (includeMic) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioTracks.push(...micStream.getAudioTracks());
        } catch {
          warnSlot.replaceChildren(notice('Microphone permission was denied; continuing with screen capture only.', 'warn'));
        }
      }

      if (audioTracks.length > 1) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (AC) {
          mixedAudioCtx = new AC();
          const dest = mixedAudioCtx.createMediaStreamDestination();
          audioTracks.forEach((tr) => {
            const src = mixedAudioCtx.createMediaStreamSource(new MediaStream([tr]));
            src.connect(dest);
          });
          tracks.push(...dest.stream.getAudioTracks());
        }
      } else if (audioTracks.length === 1) {
        tracks.push(audioTracks[0]);
      }

      const combined = new MediaStream(tracks);
      chunks = [];
      recordedBlob = null;
      elapsedSec = 0;
      playback.hidden = true;
      preview.srcObject = displayStream;
      preview.hidden = false;

      const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
        .find((m) => globalThis.MediaRecorder.isTypeSupported?.(m)) || '';
      recorder = new MediaRecorder(combined, mimeType ? { mimeType } : undefined);
      recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      recorder.onstop = () => {
        stopStreams();
        recordedBlob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
        if (videoUrl) URL.revokeObjectURL(videoUrl);
        videoUrl = URL.createObjectURL(recordedBlob);
        playback.src = videoUrl;
        playback.hidden = false;
        startBtn.disabled = false;
        pauseBtn.disabled = true;
        pauseBtn.textContent = 'Pause';
        stopBtn.disabled = true;
        saveBtn.disabled = false;
        status.textContent = `Captured ${hms(elapsedSec)} (${formatBytes(recordedBlob.size)}).`;
      };

      displayStream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (recorder && recorder.state !== 'inactive') recorder.stop();
      });

      recorder.start(500);
      startBtn.disabled = true;
      pauseBtn.disabled = false;
      stopBtn.disabled = false;
      saveBtn.disabled = true;
      status.textContent = `Recording screen… ${hms(elapsedSec)}`;
      timerId = setInterval(() => {
        if (recorder?.state === 'recording') {
          elapsedSec += 1;
          status.textContent = `Recording screen… ${hms(elapsedSec)}`;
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
        status.textContent = `Recording screen… ${hms(elapsedSec)}`;
      }
    }

    function stop() {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    }

    if (!supported) {
      startBtn.disabled = true;
      warnSlot.replaceChildren(notice('Screen recording requires navigator.mediaDevices.getDisplayMedia and MediaRecorder in this browser.', 'warn'));
    }

    ctx.onCleanup(() => {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      stopStreams();
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    });

    root.append(stack(
      warnSlot,
      micCheck,
      el('div', { class: 'toolbar' }, startBtn, pauseBtn, stopBtn, saveBtn),
      status,
      preview,
      playback,
    ));
  },
};
