// Wave 4 Media tools: Video speed multiplier (WebM/MP4 re-encode), Video bitrate/size compressor, and Audio waveform art.
import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { canvasToBlob } from '../lib/imaging.js';
import { state as appState } from '../app/state.js';
import { busy, button, colorInput, download, field, fileDrop, numberInput, select, slider, stack } from '../ui.js';

function pickMime() {
  const opts = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return opts.find((m) => globalThis.MediaRecorder?.isTypeSupported?.(m)) || '';
}

export const videoSpeed = {
  mount(root, ctx) {
    let url = ''; let stem = 'speed'; let rate = 1.5;
    const video = el('video', { controls: true, playsinline: true, style: { width: '100%', maxHeight: '300px', borderRadius: 'var(--r-s)', background: '#000' } });
    const stage = el('div', { class: 'preview-stage', hidden: true }, video);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a video to preview and re-encode at 0.25x to 4x speed.');
    const sSlider = slider({ label: 'Playback speed', min: 0.25, max: 4.0, step: 0.25, value: rate, format: (v) => `${v}x`, onInput: (v) => { rate = v; video.playbackRate = v; } });
    const goBtn = button('Render sped-up clip', renderClip, { variant: 'primary', icon: 'download' });
    goBtn.disabled = true;

    video.addEventListener('loadedmetadata', () => {
      video.playbackRate = rate; stage.hidden = false; goBtn.disabled = false;
      status.textContent = `Loaded (${video.videoWidth}x${video.videoHeight}, ${(video.duration || 0).toFixed(1)} s).`; status.className = 'tool-status is-ok';
    });

    async function renderClip() {
      const mime = pickMime();
      if (!mime || !globalThis.MediaRecorder) { status.textContent = 'MediaRecorder unavailable.'; status.className = 'tool-status is-error'; return; }
      let raf = null;
      await busy(goBtn, async () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth || 640; canvas.height = video.videoHeight || 360;
          const g = canvas.getContext('2d');
          await new Promise((r) => { video.onseeked = r; video.currentTime = 0; });
          video.playbackRate = rate;
          const stream = canvas.captureStream(30);
          if (video.captureStream) video.captureStream().getAudioTracks().forEach((tr) => stream.addTrack(tr));
          const chunks = []; const rec = new MediaRecorder(stream, { mimeType: mime });
          rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
          const done = new Promise((r) => { rec.onstop = r; });
          const loop = () => {
            g.drawImage(video, 0, 0, canvas.width, canvas.height);
            if (!video.ended && !video.paused) raf = requestAnimationFrame(loop);
            else if (rec.state === 'recording') rec.stop();
          };
          rec.start(250); await video.play(); raf = requestAnimationFrame(loop); await done;
          const blob = new Blob(chunks, { type: mime });
          download(blob, `${stem}-${rate}x.webm`);
          status.textContent = `Saved ${formatBytes(blob.size)} at ${rate}x speed.`; status.className = 'tool-status is-ok';
        } finally { if (raf) cancelAnimationFrame(raf); video.onseeked = null; }
      });
    }

    function open(f) { if (!f) return; if (url) URL.revokeObjectURL(url); stem = fileStem(f.name); url = URL.createObjectURL(f); video.src = url; }
    appState.onLeave(() => { if (url) URL.revokeObjectURL(url); });
    root.append(stack(fileDrop({ accept: 'video/*', label: 'Drop a video to change playback speed', onFiles: ([f]) => f && open(f) }).el, el('div', { class: 'options' }, sSlider, el('div', { class: 'toolbar' }, goBtn)), status, stage));
    if (ctx.files?.[0]) open(ctx.files[0]);
  },
};

export const videoCompress = {
  mount(root, ctx) {
    let url = ''; let stem = 'compressed'; let maxW = 720; let kbps = 900;
    const video = el('video', { controls: true, playsinline: true, style: { width: '100%', maxHeight: '280px', borderRadius: 'var(--r-s)', background: '#000' } });
    const stage = el('div', { class: 'preview-stage', hidden: true }, video);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a video to scale width and re-encode at a lower target bitrate.');
    const wSel = select([['480', '480px width'], ['720', '720px width'], ['1080', '1080px width']], '720', (v) => { maxW = Number(v); });
    const kIn = numberInput(kbps, { min: 150, max: 8000, step: 100, onInput: () => { kbps = Math.max(150, Number(kIn.value) || 900); } });
    const goBtn = button('Compress & download WebM', runCompress, { variant: 'primary', icon: 'download' });
    goBtn.disabled = true;

    video.addEventListener('loadedmetadata', () => { stage.hidden = false; goBtn.disabled = false; status.textContent = `Source: ${video.videoWidth}x${video.videoHeight} px.`; status.className = 'tool-status is-ok'; });

    async function runCompress() {
      const mime = pickMime();
      if (!mime || !globalThis.MediaRecorder) { status.textContent = 'MediaRecorder unavailable.'; status.className = 'tool-status is-error'; return; }
      let raf = null;
      await busy(goBtn, async () => {
        try {
          const vw = video.videoWidth || 640; const vh = video.videoHeight || 360;
          const outW = Math.min(vw, maxW); const outH = Math.max(2, Math.round((outW * vh) / vw) & ~1);
          const canvas = document.createElement('canvas'); canvas.width = outW; canvas.height = outH;
          const g = canvas.getContext('2d');
          await new Promise((r) => { video.onseeked = r; video.currentTime = 0; });
          const stream = canvas.captureStream(24);
          if (video.captureStream) video.captureStream().getAudioTracks().forEach((tr) => stream.addTrack(tr));
          const chunks = []; const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: kbps * 1000 });
          rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
          const done = new Promise((r) => { rec.onstop = r; });
          const loop = () => { g.drawImage(video, 0, 0, outW, outH); if (!video.ended && !video.paused) raf = requestAnimationFrame(loop); else if (rec.state === 'recording') rec.stop(); };
          rec.start(250); await video.play(); raf = requestAnimationFrame(loop); await done;
          const blob = new Blob(chunks, { type: mime });
          download(blob, `${stem}-${outW}p.webm`);
          status.textContent = `Compressed to ${formatBytes(blob.size)} (${outW}x${outH}).`; status.className = 'tool-status is-ok';
        } finally { if (raf) cancelAnimationFrame(raf); video.onseeked = null; }
      });
    }

    function open(f) { if (!f) return; if (url) URL.revokeObjectURL(url); stem = fileStem(f.name); url = URL.createObjectURL(f); video.src = url; }
    appState.onLeave(() => { if (url) URL.revokeObjectURL(url); });
    root.append(stack(fileDrop({ accept: 'video/*', label: 'Drop video to compress', onFiles: ([f]) => f && open(f) }).el, el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Target width', wSel), field('Target video bitrate (kbps)', kIn)), el('div', { class: 'toolbar' }, goBtn)), status, stage));
    if (ctx.files?.[0]) open(ctx.files[0]);
  },
};

export const audioWaveform = {
  mount(root, ctx) {
    let samples = null; let stem = 'waveform'; let barCol = '#fafafa'; let bgCol = '#0f172a';
    const canvas = el('canvas', { class: 'preview-canvas', width: 960, height: 260 });
    const stage = el('div', { class: 'preview-stage', hidden: true }, canvas);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open an audio file to render and download a clean PNG waveform.');
    const bPick = colorInput(barCol, ({ text, valid }) => { if (valid) { barCol = text; draw(); } });
    const gPick = colorInput(bgCol, ({ text, valid }) => { if (valid) { bgCol = text; draw(); } });
    const saveBtn = button('Download waveform PNG', async () => samples && download(await canvasToBlob(canvas, 'image/png', 1), `${stem}-waveform.png`), { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    function draw() {
      if (!samples) return;
      const W = 960; const H = 260; canvas.width = W; canvas.height = H;
      const c = canvas.getContext('2d'); c.fillStyle = bgCol; c.fillRect(0, 0, W, H);
      c.fillStyle = barCol;
      const step = Math.max(1, Math.floor(samples.length / W));
      for (let x = 0; x < W; x += 2) {
        let peak = 0;
        const start = x * step; const end = Math.min(samples.length, start + step * 2);
        for (let i = start; i < end; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
        const h = Math.max(2, peak * (H - 24));
        c.fillRect(x, (H - h) / 2, 1.5, h);
      }
      stage.hidden = false; saveBtn.disabled = false;
    }

    async function open(f) {
      if (!f) return;
      stem = fileStem(f.name);
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      try {
        const dec = await ac.decodeAudioData(await f.arrayBuffer());
        samples = dec.getChannelData(0).slice();
        draw(); status.textContent = `Rendered waveform (${dec.duration.toFixed(2)} s).`; status.className = 'tool-status is-ok';
      } catch (err) { status.textContent = err.message || 'Could not decode audio.'; status.className = 'tool-status is-error'; }
      finally { ac.close().catch(() => {}); }
    }
    root.append(stack(fileDrop({ accept: 'audio/*,.wav,.mp3,.ogg,.m4a,.flac', label: 'Drop audio file to draw waveform', onFiles: ([f]) => f && open(f) }).el, el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Waveform color', bPick.el), field('Background color', gPick.el)), el('div', { class: 'toolbar' }, saveBtn)), status, stage));
    if (ctx.files?.[0]) open(ctx.files[0]);
  },
};
