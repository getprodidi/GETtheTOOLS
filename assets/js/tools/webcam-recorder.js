import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { hms } from '../lib/time.js';
import { state as appState } from '../app/state.js';
import { button, checkbox, download, stack } from '../ui.js';

function pickMime() {
  const opts = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return opts.find((m) => globalThis.MediaRecorder?.isTypeSupported?.(m)) || '';
}

export default {
  mount(root) {
    let stream = null;
    let recorder = null;
    let chunks = [];
    let recordedBlob = null;
    let videoUrl = '';
    let includeMic = true;
    let mirror = true;
    let elapsed = 0;
    let timerId = null;

    const preview = el('video', { autoplay: true, muted: true, playsinline: true, hidden: true, style: { width: '100%', maxHeight: '320px', borderRadius: 'var(--r-s)', background: '#000', transform: 'scaleX(-1)' } });
    const playback = el('video', { controls: true, playsinline: true, hidden: true, style: { width: '100%', maxHeight: '320px', borderRadius: 'var(--r-s)', background: '#000' } });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Click Start webcam to preview & record locally with camera and optional mic.');

    const micCheck = checkbox('Record microphone audio', includeMic, (v) => { includeMic = v; });
    const mirrorCheck = checkbox('Mirror live preview', mirror, (v) => { mirror = v; preview.style.transform = v ? 'scaleX(-1)' : ''; });

    const startBtn = button('Start webcam', startCam, { variant: 'primary' });
    const recBtn = button('Start recording', startRec);
    const stopBtn = button('Stop recording', stopAll);
    const saveBtn = button('Download video', () => recordedBlob && download(recordedBlob, `webcam-clip.${recordedBlob.type.includes('mp4') ? 'mp4' : 'webm'}`), { icon: 'download' });
    recBtn.disabled = stopBtn.disabled = saveBtn.disabled = true;

    function stopTracks() {
      if (timerId) { clearInterval(timerId); timerId = null; }
      stream?.getTracks().forEach((tr) => tr.stop());
      stream = null;
      preview.srcObject = null;
      preview.hidden = true;
    }

    async function startCam() {
      if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) {
        status.textContent = 'Webcam or MediaRecorder API is unavailable in this browser.';
        status.className = 'tool-status is-error';
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: includeMic });
        preview.srcObject = stream;
        await preview.play();
        preview.hidden = false;
        recBtn.disabled = false;
        status.textContent = 'Camera ready. Click Start recording whenever ready.';
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = `Camera permission error (${err.message || err.name}).`;
        status.className = 'tool-status is-error';
      }
    }

    function startRec() {
      if (!stream) return;
      const mime = pickMime();
      if (!mime) {
        status.textContent = 'No supported video recording codec in this browser.';
        status.className = 'tool-status is-error';
        return;
      }
      chunks = [];
      recorder = new MediaRecorder(stream, { mimeType: mime });
      recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      recorder.onstop = () => {
        recordedBlob = new Blob(chunks, { type: mime });
        if (videoUrl) URL.revokeObjectURL(videoUrl);
        videoUrl = URL.createObjectURL(recordedBlob);
        playback.src = videoUrl;
        playback.hidden = false;
        saveBtn.disabled = false;
        status.textContent = `Recorded ${hms(elapsed)} (${formatBytes(recordedBlob.size)}).`;
        status.className = 'tool-status is-ok';
        stopTracks();
      };
      elapsed = 0;
      recorder.start(500);
      recBtn.disabled = true;
      stopBtn.disabled = false;
      timerId = setInterval(() => {
        elapsed += 1;
        status.textContent = `Recording... ${hms(elapsed)}`;
      }, 1000);
    }

    function stopAll() {
      stopBtn.disabled = true;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      else stopTracks();
    }

    appState.onLeave(() => {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      stopTracks();
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    });

    root.append(stack(
      el('div', { class: 'options' },
        micCheck,
        mirrorCheck,
        el('div', { class: 'toolbar' }, startBtn, recBtn, stopBtn, saveBtn)),
      status,
      preview,
      playback,
    ));
  },
};
