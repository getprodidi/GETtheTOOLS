import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { hms } from '../lib/time.js';
import { state as appState } from '../app/state.js';
import { busy, button, download, field, fileDrop, numberInput, stack, stats } from '../ui.js';

function pickMime() {
  const opts = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return opts.find((m) => globalThis.MediaRecorder?.isTypeSupported?.(m)) || '';
}

export default {
  mount(root, ctx) {
    let videoUrl = '';
    let stem = 'trimmed';
    let duration = 0;

    const video = el('video', { controls: true, playsinline: true, style: { width: '100%', maxHeight: '320px', borderRadius: 'var(--r-s)', background: '#000' } });
    const stage = el('div', { class: 'preview-stage' }, video);
    stage.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a video file, set Start and End seconds, then trim in real time in browser.');
    const statSlot = el('div');

    const startIn = numberInput(0, { min: 0, step: 0.1 });
    const endIn = numberInput(5, { min: 0.1, step: 0.1 });
    const markStart = button('Set Start = current', () => { startIn.value = Number(video.currentTime.toFixed(2)); }, { size: 'sm' });
    const markEnd = button('Set End = current', () => { endIn.value = Number(video.currentTime.toFixed(2)); }, { size: 'sm' });
    const trimBtn = button('Trim & download clip', trimNow, { variant: 'primary', icon: 'download' });
    markStart.disabled = markEnd.disabled = trimBtn.disabled = true;

    video.addEventListener('loadedmetadata', () => {
      duration = video.duration || 0;
      startIn.max = endIn.max = duration;
      startIn.value = 0;
      endIn.value = Number(Math.min(duration, 10).toFixed(2));
      stage.hidden = false;
      markStart.disabled = markEnd.disabled = trimBtn.disabled = false;
      statSlot.replaceChildren(stats([
        ['Dimensions', `${video.videoWidth} × ${video.videoHeight} px`],
        ['Total length', hms(duration, { decimals: 2 })],
      ]));
      status.textContent = `Ready to trim (${hms(duration, { decimals: 2 })}).`;
      status.className = 'tool-status is-ok';
    });

    async function trimNow() {
      const t0 = Math.max(0, Number(startIn.value) || 0);
      const t1 = Math.min(duration, Number(endIn.value) || duration);
      if (t1 <= t0 + 0.05) {
        status.textContent = 'End time must be greater than Start time.';
        status.className = 'tool-status is-error';
        return;
      }
      const mime = pickMime();
      if (!mime || !globalThis.MediaRecorder) {
        status.textContent = 'This browser lacks MediaRecorder support for video clipping.';
        status.className = 'tool-status is-error';
        return;
      }
      let raf = null;
      await busy(trimBtn, async () => {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 360;
        const g = canvas.getContext('2d');
        try {
        await new Promise((resolve) => {
          video.onseeked = resolve;
          video.currentTime = t0;
        });

        const canvasStream = canvas.captureStream(30);
        if (video.captureStream) {
          const vs = video.captureStream();
          vs.getAudioTracks().forEach((tr) => canvasStream.addTrack(tr));
        }

        const chunks = [];
        const rec = new MediaRecorder(canvasStream, { mimeType: mime });
        rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
        const done = new Promise((res) => { rec.onstop = res; });

        const drawLoop = () => {
          g.drawImage(video, 0, 0, canvas.width, canvas.height);
          if (video.currentTime < t1 && !video.paused && !video.ended) {
            raf = requestAnimationFrame(drawLoop);
          } else if (rec.state === 'recording') {
            video.pause();
            rec.stop();
          }
        };

        rec.start(250);
        await video.play();
        raf = requestAnimationFrame(drawLoop);
        await done;

        const blob = new Blob(chunks, { type: mime });
        download(blob, `${stem}-${t0.toFixed(1)}-${t1.toFixed(1)}s.${mime.includes('mp4') ? 'mp4' : 'webm'}`);
        status.textContent = `Saved ${formatBytes(blob.size)} trimmed clip (${(t1 - t0).toFixed(2)} s).`;
        status.className = 'tool-status is-ok';
        } finally {
          if (raf) cancelAnimationFrame(raf);
          video.onseeked = null;
        }
      });
    }

    async function loadFile(file) {
      if (!file) return;
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      stem = fileStem(file.name);
      videoUrl = URL.createObjectURL(file);
      video.src = videoUrl;
    }

    appState.onLeave(() => { if (videoUrl) URL.revokeObjectURL(videoUrl); });

    root.append(stack(
      fileDrop({ accept: 'video/*', label: 'Drop a video clip to trim', onFiles: ([f]) => f && loadFile(f) }).el,
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Start time (sec)', startIn), field('End time (sec)', endIn)),
        el('div', { class: 'toolbar' }, markStart, markEnd, trimBtn)),
      status,
      statSlot,
      stage,
    ));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
  },
};
