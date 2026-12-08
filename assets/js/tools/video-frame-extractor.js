import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { canvasToBlob, makeCanvas } from '../lib/imaging.js';
import { hms } from '../lib/time.js';
import { createZip } from '../lib/zip.js';
import { busy, button, download, field, fileDrop, notice, numberInput, select, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let videoUrl = '';
    let sourceFile = null;
    const frames = [];
    const state = { count: 6, format: 'png' };

    const video = el('video', { controls: true, playsinline: true, style: { width: '100%', maxHeight: '360px', borderRadius: 'var(--r-s)', background: '#000' } });
    const info = el('p', { class: 'muted' });
    const warnSlot = el('div');
    const grid = el('div', { class: 'frame-grid' });

    const countIn = numberInput(state.count, { min: 1, max: 24, step: 1, onInput: () => { state.count = Math.min(24, Math.max(1, Math.round(Number(countIn.value) || 6))); } });
    const fmtSel = select([['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP']], state.format, (v) => { state.format = v; });
    const captureBtn = button('Capture current frame', captureCurrent, { variant: 'primary', icon: 'image' });
    const batchBtn = button('Extract evenly spaced frames', extractBatch, { icon: 'film' });
    const zipBtn = button('Download all frames (ZIP)', saveZip, { icon: 'download' });
    const clearBtn = button('Clear frames', clearFrames, { size: 'sm' });
    zipBtn.disabled = true;
    clearBtn.disabled = true;

    const work = stack(
      info,
      warnSlot,
      video,
      el('div', { class: 'toolbar' },
        button('-1 s', () => seekBy(-1), { size: 'sm' }),
        button('+1 s', () => seekBy(1), { size: 'sm' }),
        captureBtn,
        batchBtn),
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' },
          field('Number of evenly spaced frames', countIn),
          field('Image format', fmtSel))),
      el('div', { class: 'toolbar' }, zipBtn, clearBtn),
      grid,
    );
    work.hidden = true;

    function seekBy(delta) {
      if (!Number.isFinite(video.duration)) return;
      video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + delta));
    }

    function clearFrames() {
      for (const f of frames) URL.revokeObjectURL(f.url);
      frames.length = 0;
      paintFrames();
    }

    function paintFrames() {
      zipBtn.disabled = frames.length === 0;
      clearBtn.disabled = frames.length === 0;
      grid.replaceChildren(...frames.map((frame) => el('div', { class: 'frame-card' },
        el('img', { src: frame.url, alt: frame.name }),
        el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('span', { class: 'field__hint' }, frame.label),
          button('', () => download(frame.blob, frame.name), { size: 'sm', icon: 'download', title: 'Download frame', 'aria-label': `Download ${frame.name}` })))));
    }

    async function grabAt(timeSec) {
      await new Promise((resolve, reject) => {
        const onReady = () => { cleanup(); resolve(); };
        const onError = () => { cleanup(); reject(new Error('Could not seek to the requested frame.')); };
        const cleanup = () => {
          video.removeEventListener('seeked', onReady);
          video.removeEventListener('loadeddata', onReady);
          video.removeEventListener('error', onError);
        };
        if (Math.abs(video.currentTime - timeSec) < 0.01 && video.readyState >= 2) {
          resolve();
          return;
        }
        if (Math.abs(video.currentTime - timeSec) < 0.01) {
          video.addEventListener('loadeddata', onReady, { once: true });
        } else {
          video.addEventListener('seeked', onReady, { once: true });
          video.currentTime = timeSec;
        }
        video.addEventListener('error', onError, { once: true });
      });
      const canvas = makeCanvas(video.videoWidth || 640, video.videoHeight || 360);
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      const mime = state.format === 'jpeg' ? 'image/jpeg' : state.format === 'webp' ? 'image/webp' : 'image/png';
      const ext = state.format === 'jpeg' ? 'jpg' : state.format;
      const blob = await canvasToBlob(canvas, mime, 0.9);
      const stamp = timeSec.toFixed(2);
      const name = `${fileStem(sourceFile?.name || 'video')}-${stamp}s.${ext}`;
      frames.push({ name, label: `${stamp}s (${formatBytes(blob.size)})`, blob, url: URL.createObjectURL(blob) });
    }

    async function captureCurrent() {
      if (!sourceFile || !video.videoWidth) return;
      await busy(captureBtn, async () => {
        await grabAt(video.currentTime || 0);
        paintFrames();
      });
    }

    async function extractBatch() {
      if (!sourceFile || !Number.isFinite(video.duration) || video.duration <= 0) return;
      await busy(batchBtn, async () => {
        const total = state.count;
        for (let i = 0; i < total; i += 1) {
          const t = total === 1 ? video.duration / 2 : (i / (total - 1)) * Math.max(0, video.duration - 0.05);
          await grabAt(t);
        }
        paintFrames();
      });
    }

    async function saveZip() {
      if (!frames.length) return;
      await busy(zipBtn, async () => {
        const archive = await createZip(frames.map((f) => ({ path: f.name, data: f.blob })));
        download(archive, `${fileStem(sourceFile?.name || 'frames')}-frames.zip`);
      });
    }

    function load(file) {
      clearFrames();
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      sourceFile = file;
      videoUrl = URL.createObjectURL(file);
      work.hidden = false;
      warnSlot.replaceChildren();
      captureBtn.disabled = true;
      batchBtn.disabled = true;
      info.textContent = `Loading ${file.name}…`;
      video.src = videoUrl;
      video.onloadedmetadata = () => {
        captureBtn.disabled = false;
        batchBtn.disabled = false;
        info.textContent = `${file.name} (${video.videoWidth} × ${video.videoHeight}, ${hms(video.duration)}).`;
      };
      video.onerror = () => {
        warnSlot.replaceChildren(notice(`${file.name} could not be decoded by this browser. Try MP4 (H.264) or WebM (VP8/VP9).`, 'error'));
      };
    }

    ctx.onCleanup(() => {
      clearFrames();
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    });

    const drop = fileDrop({
      accept: 'video/*,.mp4,.webm,.mov,.mkv,.ogg',
      multiple: false,
      label: 'Drop a video file here to capture still frames',
      hint: 'Extracts PNG, JPEG, or WebP screenshots using your browser video decoder.',
      onFiles: ([file]) => load(file),
    });
    root.append(stack(drop.el, work));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
