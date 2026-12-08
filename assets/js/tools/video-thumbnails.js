import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { canvasToBlob } from '../lib/imaging.js';
import { createZip } from '../lib/zip.js';
import { busy, button, checkbox, download, field, fileDrop, numberInput, stack, stats } from '../ui.js';

function seekTo(video, time) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', finish);
      resolve();
    };
    video.addEventListener('seeked', finish, { once: true });
    video.currentTime = time;
    setTimeout(finish, 2500);
  });
}

export default {
  mount(root, ctx) {
    let videoFile = null;
    let videoUrl = '';
    const urls = [];
    let sheetBlob = null;
    let frameBlobs = [];

    const colsIn = numberInput(4, { min: 1, max: 8, step: 1 });
    const rowsIn = numberInput(3, { min: 1, max: 8, step: 1 });
    const stampCheck = checkbox('Draw timestamp badge onto sheet tiles', true, () => {});
    const darkCheck = checkbox('Dark contact sheet backdrop', true, () => {});

    const statSlot = el('div');
    const canvas = el('canvas', { class: 'preview-canvas' });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    stage.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    const buildBtn = button('Capture contact sheet', captureSheet, { variant: 'primary' });
    const dlSheetBtn = button('Download sheet PNG', () => sheetBlob && download(sheetBlob, `${fileStem(videoFile.name)}-sheet.png`), { icon: 'download' });
    const dlZipBtn = button('Download individual PNGs (.zip)', downloadZip, { icon: 'download' });
    buildBtn.disabled = dlSheetBtn.disabled = dlZipBtn.disabled = true;

    async function loadVideo(file) {
      if (!file) return;
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      videoFile = file;
      videoUrl = URL.createObjectURL(file);
      sheetBlob = null; frameBlobs = []; stage.hidden = true;
      dlSheetBtn.disabled = dlZipBtn.disabled = true;

      const v = document.createElement('video');
      v.muted = true;
      v.preload = 'metadata';
      v.src = videoUrl;
      await new Promise((resolve, reject) => {
        v.onloadedmetadata = resolve;
        v.onerror = () => reject(new Error('This video file cannot be decoded by your browser.'));
      }).then(() => {
        statSlot.replaceChildren(stats([
          ['File', file.name],
          ['Resolution', `${v.videoWidth} × ${v.videoHeight}`],
          ['Duration', `${v.duration.toFixed(2)} s`],
          ['Size', formatBytes(file.size)],
        ]));
        buildBtn.disabled = false;
        status.textContent = `Loaded ${file.name}. Choose grid size and click Capture.`;
        status.className = 'tool-status';
      }, (err) => {
        buildBtn.disabled = true;
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      });
    }

    async function captureSheet() {
      if (!videoFile) return;
      await busy(buildBtn, async () => {
        const cols = Math.max(1, Math.min(8, Math.floor(Number(colsIn.value) || 4)));
        const rows = Math.max(1, Math.min(8, Math.floor(Number(rowsIn.value) || 3)));
        const total = cols * rows;

        const v = document.createElement('video');
        v.muted = true;
        v.preload = 'auto';
        v.src = videoUrl;
        await new Promise((resolve, reject) => {
          v.onloadeddata = resolve;
          v.onerror = () => reject(new Error('Could not load video frames.'));
        });

        const cellW = 320;
        const cellH = Math.max(90, Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * cellW));
        const pad = 12;
        const dark = darkCheck.checked;

        canvas.width = pad + cols * (cellW + pad);
        canvas.height = pad + rows * (cellH + pad);
        const c = canvas.getContext('2d');
        c.fillStyle = dark ? '#0a0a0a' : '#ffffff';
        c.fillRect(0, 0, canvas.width, canvas.height);

        const tmp = document.createElement('canvas');
        tmp.width = v.videoWidth || 640;
        tmp.height = v.videoHeight || 360;
        const tc = tmp.getContext('2d');
        frameBlobs = [];

        const dur = Math.max(0.1, v.duration || 1);
        for (let i = 0; i < total; i += 1) {
          const t = ((i + 0.5) / total) * dur;
          await seekTo(v, t);
          tc.drawImage(v, 0, 0, tmp.width, tmp.height);
          const col = i % cols;
          const row = Math.floor(i / cols);
          const dx = pad + col * (cellW + pad);
          const dy = pad + row * (cellH + pad);
          c.drawImage(tmp, dx, dy, cellW, cellH);

          if (stampCheck.checked) {
            const label = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
            c.fillStyle = 'rgba(0,0,0,0.72)';
            c.fillRect(dx + 6, dy + cellH - 24, 48, 18);
            c.fillStyle = '#ffffff';
            c.font = '11px monospace';
            c.textBaseline = 'middle';
            c.fillText(label, dx + 12, dy + cellH - 15);
          }

          const fBlob = await canvasToBlob(tmp, 'image/png', 1);
          frameBlobs.push({ name: `${fileStem(videoFile.name)}-${String(i + 1).padStart(2, '0')}.png`, data: new Uint8Array(await fBlob.arrayBuffer()) });
        }

        sheetBlob = await canvasToBlob(canvas, 'image/png', 1);
        stage.hidden = false;
        dlSheetBtn.disabled = dlZipBtn.disabled = false;
        status.textContent = `Captured ${total} thumbnails across ${dur.toFixed(1)} s video.`;
        status.className = 'tool-status is-ok';
      });
    }

    async function downloadZip() {
      if (!frameBlobs.length) return;
      await busy(dlZipBtn, async () => {
        const zip = await createZip(frameBlobs.map((f) => ({ path: f.name, data: f.data })));
        download(zip, `${fileStem(videoFile.name)}-thumbnails.zip`);
      });
    }

    const drop = fileDrop({ accept: 'video/*,.mp4,.webm,.mov,.mkv', multiple: false, label: 'Drop a video file to inspect metadata & capture thumbnail sheet', onFiles: ([f]) => loadVideo(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Thumbnail sheet layout'),
        el('div', { class: 'grid-2' }, field('Columns', colsIn), field('Rows', rowsIn)),
        el('div', { class: 'grid-2' }, stampCheck, darkCheck)),
      el('div', { class: 'toolbar' }, buildBtn, dlSheetBtn, dlZipBtn),
      status,
      statSlot,
      stage,
    ));

    if (ctx.files?.[0]) loadVideo(ctx.files[0]);
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      while (urls.length) URL.revokeObjectURL(urls.pop());
    };
  },
};
