import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { parseGifFrames } from '../lib/gif.js';
import { canvasToBlob } from '../lib/imaging.js';
import { createZip } from '../lib/zip.js';
import { busy, button, download, fileDrop, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let extracted = [];
    let stem = 'gif';
    const urls = [];

    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const grid = el('div', { class: 'frame-grid' });
    const zipBtn = button('Download all frames as ZIP', downloadAll, { variant: 'primary', icon: 'download' });
    zipBtn.disabled = true;

    function revokeUrls() {
      while (urls.length) URL.revokeObjectURL(urls.pop());
    }

    async function openGif(file) {
      if (!file) return;
      revokeUrls();
      extracted = [];
      grid.replaceChildren();
      status.textContent = '';
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const decoded = parseGifFrames(bytes);
        stem = fileStem(file.name);

        const c = document.createElement('canvas');
        c.width = decoded.width;
        c.height = decoded.height;
        const ctxC = c.getContext('2d');
        const imgData = ctxC.createImageData(decoded.width, decoded.height);

        for (let i = 0; i < decoded.frames.length; i += 1) {
          const fr = decoded.frames[i];
          imgData.data.set(fr.rgba);
          ctxC.putImageData(imgData, 0, 0);
          const blob = await canvasToBlob(c, 'image/png', 1);
          const url = URL.createObjectURL(blob);
          urls.push(url);
          const name = `${stem}-frame-${String(i + 1).padStart(3, '0')}.png`;
          extracted.push({ name, blob, delayMs: fr.delayMs });
          grid.append(el('div', { class: 'frame-card' },
            el('img', { src: url, alt: name }),
            el('div', { class: 'frame-card__foot' },
              el('span', { class: 'muted' }, `#${i + 1} · ${fr.delayMs}ms`),
              button('PNG', () => download(blob, name), { size: 'sm' }))));
        }

        const totalMs = decoded.frames.reduce((s, f) => s + f.delayMs, 0);
        statSlot.replaceChildren(stats([
          ['Dimensions', `${decoded.width} × ${decoded.height}`],
          ['Frames', String(decoded.frames.length)],
          ['Duration', `${(totalMs / 1000).toFixed(2)} s`],
          ['Source size', formatBytes(file.size)],
        ]));
        zipBtn.disabled = !extracted.length;
        status.textContent = `Extracted ${extracted.length} frames.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        zipBtn.disabled = true;
        statSlot.replaceChildren();
        status.textContent = err.message || 'Could not decode GIF file.';
        status.className = 'tool-status is-error';
      }
    }

    async function downloadAll() {
      if (!extracted.length) return;
      await busy(zipBtn, async () => {
        const entries = await Promise.all(extracted.map(async (f) => ({ path: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) })));
        const zipBlob = await createZip(entries);
        download(zipBlob, `${stem}-frames.zip`);
      });
    }

    const drop = fileDrop({ accept: '.gif,image/gif', multiple: false, label: 'Drop an animated GIF here', onFiles: ([f]) => openGif(f) });
    root.append(stack(drop.el, el('div', { class: 'toolbar' }, zipBtn), status, statSlot, grid));

    if (ctx.files?.[0]) openGif(ctx.files[0]);
    return () => revokeUrls();
  },
};
