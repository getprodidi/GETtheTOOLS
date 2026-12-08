import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { encodeAnimatedGif } from '../lib/gif.js';
import { busy, button, download, field, fileDrop, numberInput, stack, stats } from '../ui.js';

function seekTo(video, t) {
  return new Promise((resolve) => {
    let done = false;
    const fin = () => { if (!done) { done = true; video.removeEventListener('seeked', fin); resolve(); } };
    video.addEventListener('seeked', fin, { once: true });
    video.currentTime = t;
    setTimeout(fin, 2000);
  });
}

export default {
  mount(root, ctx) {
    let videoFile = null;
    let videoUrl = '';
    let previewUrl = '';
    let duration = 0;

    const startIn = numberInput(0, { min: 0, step: 0.1 });
    const endIn = numberInput(3, { min: 0.2, step: 0.1 });
    const fpsIn = numberInput(8, { min: 2, max: 20, step: 1 });
    const widthIn = numberInput(360, { min: 120, max: 720, step: 20 });

    const previewImg = el('img', { alt: 'Animated GIF output preview', style: { maxWidth: '100%', maxHeight: '320px' } });
    const stage = el('div', { class: 'preview-stage' }, previewImg);
    stage.hidden = true;
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const makeBtn = button('Convert clip to animated GIF', buildGif, { variant: 'primary', icon: 'download' });
    makeBtn.disabled = true;

    async function load(file) {
      if (!file) return;
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      videoFile = file;
      videoUrl = URL.createObjectURL(file);
      stage.hidden = true;

      const v = document.createElement('video');
      v.muted = true;
      v.preload = 'metadata';
      v.src = videoUrl;
      await new Promise((resolve, reject) => {
        v.onloadedmetadata = resolve;
        v.onerror = () => reject(new Error('Could not open video file.'));
      }).then(() => {
        duration = v.duration || 1;
        startIn.value = '0';
        endIn.value = Math.min(3, duration).toFixed(1);
        endIn.max = duration.toFixed(2);
        statSlot.replaceChildren(stats([
          ['File', file.name],
          ['Resolution', `${v.videoWidth} × ${v.videoHeight}`],
          ['Duration', `${duration.toFixed(2)} s`],
        ]));
        makeBtn.disabled = false;
        status.textContent = 'Select clip range, FPS and width, then convert to GIF.';
        status.className = 'tool-status';
      }, (err) => {
        makeBtn.disabled = true;
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      });
    }

    async function buildGif() {
      if (!videoFile) return;
      await busy(makeBtn, async () => {
        const s0 = Math.max(0, Math.min(duration, Number(startIn.value) || 0));
        const s1 = Math.max(s0 + 0.1, Math.min(duration, Number(endIn.value) || Math.min(s0 + 3, duration)));
        const fps = Math.max(2, Math.min(20, Math.floor(Number(fpsIn.value) || 8)));
        const targetW = Math.max(120, Math.min(720, Math.floor(Number(widthIn.value) || 360)));

        const v = document.createElement('video');
        v.muted = true; v.preload = 'auto'; v.src = videoUrl;
        await new Promise((resolve, reject) => { v.onloadeddata = resolve; v.onerror = () => reject(new Error('Video frame load failed.')); });

        const targetH = Math.max(40, Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * targetW));
        const c = document.createElement('canvas'); c.width = targetW; c.height = targetH;
        const g = c.getContext('2d', { willReadFrequently: true });

        const totalFrames = Math.min(120, Math.max(2, Math.round((s1 - s0) * fps)));
        const delayMs = Math.round(1000 / fps);
        const frames = [];

        status.textContent = `Capturing ${totalFrames} video frames...`;
        for (let i = 0; i < totalFrames; i += 1) {
          const t = s0 + (i / Math.max(1, totalFrames - 1)) * (s1 - s0);
          await seekTo(v, t);
          g.drawImage(v, 0, 0, targetW, targetH);
          frames.push({ rgba: g.getImageData(0, 0, targetW, targetH).data.slice(), delayMs });
        }

        const gifBytes = encodeAnimatedGif(frames, { width: targetW, height: targetH, delayMs, loop: 0 });
        const blob = new Blob([gifBytes], { type: 'image/gif' });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(blob);
        previewImg.src = previewUrl;
        stage.hidden = false;
        download(blob, `${fileStem(videoFile.name)}.gif`);
        status.textContent = `Built ${totalFrames}-frame GIF (${targetW}×${targetH} px, ${formatBytes(blob.size)}).`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = fileDrop({ accept: 'video/*,.mp4,.webm,.mov', multiple: false, label: 'Drop a short video clip to convert into an animated GIF', onFiles: ([f]) => load(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Clip & GIF encoding'),
        el('div', { class: 'grid-2' }, field('Start (seconds)', startIn), field('End (seconds)', endIn)),
        el('div', { class: 'grid-2' }, field('Frame rate (fps)', fpsIn), field('Max width (px)', widthIn))),
      el('div', { class: 'toolbar' }, makeBtn),
      status,
      statSlot,
      stage,
    ));

    if (ctx.files?.[0]) load(ctx.files[0]);
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  },
};
