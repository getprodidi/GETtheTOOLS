import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { canvasToBlob } from '../lib/imaging.js';
import { hms } from '../lib/time.js';
import { state as appState } from '../app/state.js';
import { button, download, fileDrop, slider, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let videoUrl = '';
    let fileMeta = null;

    const video = el('video', {
      controls: true,
      playsinline: true,
      muted: true,
      style: { width: '100%', maxHeight: '360px', borderRadius: 'var(--r-s)', background: '#000' },
    });
    const stage = el('div', { class: 'preview-stage' }, video);
    stage.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a local video (MP4, WebM, MOV) to inspect resolution, aspect, bitrate, and scrub frame-by-frame.');
    const statSlot = el('div');

    const scrub = slider({
      label: 'Scrub timeline', min: 0, max: 100, step: 0.1, value: 0,
      format: (v) => hms(v, { decimals: 2 }),
      onInput: (v) => { if (Number.isFinite(video.duration)) video.currentTime = v; },
    });
    const setScrub = (v, maxDur) => {
      const inp = scrub.querySelector('input');
      const out = scrub.querySelector('output');
      if (inp) {
        if (maxDur !== undefined) inp.max = String(maxDur);
        inp.value = String(v);
      }
      if (out) out.textContent = hms(v, { decimals: 2 });
    };
    scrub.hidden = true;

    const snapBtn = button('Save current frame PNG', async () => {
      if (!video.videoWidth) return;
      const c = document.createElement('canvas');
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      download(await canvasToBlob(c, 'image/png', 1), `${fileMeta.name.replace(/\.[^.]+$/, '')}-${video.currentTime.toFixed(2)}s.png`);
    }, { variant: 'primary', icon: 'download' });
    const stepBack = button('-1/30 s frame', () => { if (video.duration) video.currentTime = Math.max(0, video.currentTime - 1 / 30); }, { size: 'sm' });
    const stepFwd = button('+1/30 s frame', () => { if (video.duration) video.currentTime = Math.min(video.duration, video.currentTime + 1 / 30); }, { size: 'sm' });
    snapBtn.disabled = stepBack.disabled = stepFwd.disabled = true;

    function gcd(a, b) { return b ? gcd(b, a % b) : a; }

    video.addEventListener('loadedmetadata', () => {
      const dur = video.duration || 0;
      const w = video.videoWidth || 0;
      const h = video.videoHeight || 0;
      const g = w && h ? gcd(w, h) : 1;
      const ratio = w && h ? `${w / g}:${h / g}` : '-';
      const kbps = dur > 0 ? Math.round((fileMeta.size * 8) / dur / 1000) : 0;

      setScrub(0, dur || 100);
      scrub.hidden = false;
      stage.hidden = false;
      snapBtn.disabled = stepBack.disabled = stepFwd.disabled = false;

      statSlot.replaceChildren(stats([
        ['Resolution', `${w} × ${h} px (${ratio})`],
        ['Duration', hms(dur, { decimals: 2 })],
        ['File size', formatBytes(fileMeta.size)],
        ['Avg bitrate', kbps ? `${kbps} kbps` : '-'],
      ]));
      status.textContent = `Loaded ${fileMeta.name} (${fileMeta.type || 'video'}).`;
      status.className = 'tool-status is-ok';
    });

    video.addEventListener('timeupdate', () => { setScrub(video.currentTime); });

    async function loadFile(file) {
      if (!file) return;
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      fileMeta = file;
      videoUrl = URL.createObjectURL(file);
      video.src = videoUrl;
    }

    appState.onLeave(() => { if (videoUrl) URL.revokeObjectURL(videoUrl); });

    root.append(stack(
      fileDrop({ accept: 'video/*', label: 'Drop a video file to inspect metadata & frames', onFiles: ([f]) => f && loadFile(f) }).el,
      scrub,
      el('div', { class: 'toolbar' }, stepBack, stepFwd, snapBtn),
      status,
      statSlot,
      stage,
    ));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
  },
};
