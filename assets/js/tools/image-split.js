import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { canvasToBlob, loadImage } from '../lib/imaging.js';
import { createZip } from '../lib/zip.js';
import { busy, button, download, field, fileDrop, numberInput, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let source = null;
    let fileName = 'tile';

    const rowsIn = numberInput(2, { min: 1, max: 12, step: 1, onInput: redraw });
    const colsIn = numberInput(2, { min: 1, max: 12, step: 1, onInput: redraw });

    const canvas = el('canvas', { class: 'preview-canvas' });
    const stage = el('div', { class: 'preview-stage preview-stage--checker' }, canvas);
    stage.hidden = true;
    const meta = el('p', { class: 'muted' }, 'Open an image to split it into equal grid tiles.');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const zipBtn = button('Split and download ZIP', exportZip, { variant: 'primary', icon: 'download' });
    zipBtn.disabled = true;

    const gridOut = el('div', { class: 'frame-grid' });

    function redraw() {
      if (!source) return;
      const rows = Math.max(1, Math.min(12, Math.floor(Number(rowsIn.value) || 1)));
      const cols = Math.max(1, Math.min(12, Math.floor(Number(colsIn.value) || 1)));
      canvas.width = source.width;
      canvas.height = source.height;
      const c = canvas.getContext('2d');
      c.drawImage(source.source ?? source, 0, 0);

      c.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      c.lineWidth = Math.max(2, Math.round(source.width / 300));
      c.setLineDash([8, 6]);
      for (let r = 1; r < rows; r += 1) {
        const y = Math.round((r * source.height) / rows);
        c.beginPath(); c.moveTo(0, y); c.lineTo(source.width, y); c.stroke();
      }
      for (let col = 1; col < cols; col += 1) {
        const x = Math.round((col * source.width) / cols);
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, source.height); c.stroke();
      }

      const tileW = Math.floor(source.width / cols);
      const tileH = Math.floor(source.height / rows);
      meta.textContent = `${source.width} × ${source.height} px -> ${rows * cols} tiles (~${tileW} × ${tileH} px each).`;
      stage.hidden = false;
      zipBtn.disabled = false;
    }

    async function renderTiles() {
      const rows = Math.max(1, Math.min(12, Math.floor(Number(rowsIn.value) || 1)));
      const cols = Math.max(1, Math.min(12, Math.floor(Number(colsIn.value) || 1)));
      const tileCanvas = document.createElement('canvas');
      const tc = tileCanvas.getContext('2d');
      const tiles = [];

      for (let r = 0; r < rows; r += 1) {
        const y0 = Math.round((r * source.height) / rows);
        const y1 = Math.round(((r + 1) * source.height) / rows);
        const th = Math.max(1, y1 - y0);
        for (let c = 0; c < cols; c += 1) {
          const x0 = Math.round((c * source.width) / cols);
          const x1 = Math.round(((c + 1) * source.width) / cols);
          const tw = Math.max(1, x1 - x0);
          tileCanvas.width = tw;
          tileCanvas.height = th;
          tc.clearRect(0, 0, tw, th);
          tc.drawImage(source.source ?? source, x0, y0, tw, th, 0, 0, tw, th);
          const blob = await canvasToBlob(tileCanvas, 'image/png', 1);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          tiles.push({ name: `${fileName}-r${r + 1}-c${c + 1}.png`, bytes, blob });
        }
      }
      return tiles;
    }

    async function exportZip() {
      if (!source) return;
      await busy(zipBtn, async () => {
        const tiles = await renderTiles();
        const zipBlob = await createZip(tiles.map(({ name, bytes }) => ({ path: name, data: bytes })));
        download(zipBlob, `${fileName}-tiles.zip`);

        const cards = tiles.slice(0, 12).map((tile) => {
          const url = URL.createObjectURL(tile.blob);
          const img = el('img', { src: url, alt: tile.name });
          img.onload = () => URL.revokeObjectURL(url);
          return el('div', { class: 'frame-card' },
            img,
            el('div', { class: 'frame-card__foot' },
              el('span', { class: 'muted' }, tile.name),
              button('PNG', () => download(tile.blob, tile.name), { size: 'sm' })));
        });
        gridOut.replaceChildren(...cards);
        status.textContent = `Packed ${tiles.length} PNG tiles into ${fileName}-tiles.zip.`;
        status.className = 'tool-status is-ok';
      });
    }

    async function open(file) {
      if (!file) return;
      const loaded = await loadImage(file);
      source?.close?.();
      source = loaded;
      fileName = fileStem(file.name);
      gridOut.replaceChildren();
      redraw();
    }

    const drop = fileDrop({ accept: 'image/*', multiple: false, label: 'Drop an image to split', onFiles: ([f]) => open(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Grid cuts'),
        el('div', { class: 'grid-2' }, field('Rows', rowsIn), field('Columns', colsIn))),
      el('div', { class: 'toolbar' }, zipBtn),
      meta,
      status,
      stage,
      gridOut,
    ));

    if (ctx.files?.[0]) open(ctx.files[0]);
    return () => source?.close?.();
  },
};
