import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { state as appState } from '../app/state.js';
import { busy, button, checkbox, download, field, fileDrop, numberInput, select, stack } from '../ui.js';

function pickMime() {
  const opts = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return opts.find((m) => globalThis.MediaRecorder?.isTypeSupported?.(m)) || '';
}

export default {
  mount(root, ctx) {
    let videoUrl = '';
    let stem = 'transformed';
    const state = { aspect: 'original', maxWidth: 1280, rotate: 0, flipH: false, mute: false };

    const video = el('video', { controls: true, playsinline: true, style: { width: '100%', maxHeight: '300px', borderRadius: 'var(--r-s)', background: '#000' } });
    const stage = el('div', { class: 'preview-stage' }, video);
    stage.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a video to crop, resize, rotate/flip, or mute audio cleanly.');

    const aspectSel = select([
      ['original', 'Original aspect (no crop)'],
      ['1:1', '1:1 Square'],
      ['16:9', '16:9 Widescreen'],
      ['9:16', '9:16 Vertical / Shorts'],
      ['4:5', '4:5 Social Feed'],
    ], state.aspect, (v) => { state.aspect = v; });
    const widthIn = numberInput(state.maxWidth, { min: 160, max: 3840, step: 16, onInput: () => { state.maxWidth = Math.max(160, Math.min(3840, Number(widthIn.value) || 720)); } });
    const rotSel = select([['0', '0°'], ['90', '90° CW'], ['180', '180°'], ['270', '270° CCW']], '0', (v) => { state.rotate = Number(v); });
    const flipCheck = checkbox('Mirror horizontally', false, (v) => { state.flipH = v; });
    const muteCheck = checkbox('Mute audio track (silent video)', false, (v) => { state.mute = v; });

    const renderBtn = button('Transform & download WebM', renderVideo, { variant: 'primary', icon: 'download' });
    renderBtn.disabled = true;

    video.addEventListener('loadedmetadata', () => {
      widthIn.value = Math.min(1280, video.videoWidth || 720);
      state.maxWidth = Number(widthIn.value);
      stage.hidden = false;
      renderBtn.disabled = false;
      status.textContent = `Source ${video.videoWidth} × ${video.videoHeight} px (${(video.duration || 0).toFixed(1)} s).`;
      status.className = 'tool-status is-ok';
    });

    function cropSourceDims(vw, vh) {
      if (state.aspect === 'original') return { sx: 0, sy: 0, sw: vw, sh: vh };
      const [arW, arH] = state.aspect.split(':').map(Number);
      const target = arW / arH;
      const cur = vw / vh;
      if (cur > target) {
        const sw = Math.round(vh * target);
        return { sx: Math.round((vw - sw) / 2), sy: 0, sw, sh: vh };
      }
      const sh = Math.round(vw / target);
      return { sx: 0, sy: Math.round((vh - sh) / 2), sw: vw, sh };
    }

    async function renderVideo() {
      const mime = pickMime();
      if (!mime || !globalThis.MediaRecorder) {
        status.textContent = 'MediaRecorder is unavailable in this browser.';
        status.className = 'tool-status is-error';
        return;
      }
      let raf = null;
      await busy(renderBtn, async () => {
        try {
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 360;
        const crop = cropSourceDims(vw, vh);
        const swapped = state.rotate === 90 || state.rotate === 270;
        const baseW = swapped ? crop.sh : crop.sw;
        const baseH = swapped ? crop.sw : crop.sh;
        const outW = Math.min(baseW, state.maxWidth);
        const outH = Math.max(2, Math.round((outW * baseH) / baseW) & ~1);

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const g = canvas.getContext('2d');

        await new Promise((res) => { video.onseeked = res; video.currentTime = 0; });
        const stream = canvas.captureStream(30);
        if (!state.mute && video.captureStream) {
          video.captureStream().getAudioTracks().forEach((tr) => stream.addTrack(tr));
        }

        const chunks = [];
        const rec = new MediaRecorder(stream, { mimeType: mime });
        rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
        const done = new Promise((res) => { rec.onstop = res; });

        const drawW = swapped ? outH : outW;
        const drawH = swapped ? outW : outH;
        const loop = () => {
          g.save();
          g.clearRect(0, 0, outW, outH);
          g.translate(outW / 2, outH / 2);
          g.rotate((state.rotate * Math.PI) / 180);
          if (state.flipH) g.scale(-1, 1);
          g.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, -drawW / 2, -drawH / 2, drawW, drawH);
          g.restore();
          if (!video.ended && !video.paused) raf = requestAnimationFrame(loop);
          else if (rec.state === 'recording') rec.stop();
        };

        rec.start(250);
        await video.play();
        raf = requestAnimationFrame(loop);
        await done;

        const blob = new Blob(chunks, { type: mime });
        download(blob, `${stem}-${outW}x${outH}.webm`);
        status.textContent = `Saved ${formatBytes(blob.size)} (${outW} × ${outH} px).`;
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
      fileDrop({ accept: 'video/*', label: 'Drop a video to crop, resize, rotate, or mute', onFiles: ([f]) => f && loadFile(f) }).el,
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Crop ratio', aspectSel), field('Max output width (px)', widthIn)),
        field('Rotation', rotSel),
        flipCheck,
        muteCheck,
        el('div', { class: 'toolbar' }, renderBtn)),
      status,
      stage,
    ));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
  },
};
