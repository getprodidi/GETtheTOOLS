import { el } from '../lib/dom.js';
import { formatHex } from '../lib/color.js';
import { fileStem } from '../lib/format.js';
import { canvasToBlob, loadImage } from '../lib/imaging.js';
import { button, colorInput, download, field, fileDrop, select, slider, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let image = null;
    let fileName = 'avatar';
    const state = { size: 400, shape: 'circle', zoom: 100, panX: 50, panY: 50, ringPx: 8, ringColor: '#ffffff', bg: '#18181b' };

    const shapeSel = select([['circle', 'Circle (X / LinkedIn / GitHub)'], ['squircle', 'Rounded square']], state.shape, (v) => { state.shape = v; redraw(); });
    const sizeSel = select([['256', '256 × 256 px'], ['400', '400 × 400 px'], ['800', '800 × 800 px']], '400', (v) => { state.size = Number(v); redraw(); });
    const zoomSlider = slider({ label: 'Zoom', min: 100, max: 250, value: state.zoom, format: (v) => `${v}%`, onInput: (v) => { state.zoom = v; redraw(); } });
    const panXSlider = slider({ label: 'Horizontal offset', min: 0, max: 100, value: state.panX, format: (v) => `${v}%`, onInput: (v) => { state.panX = v; redraw(); } });
    const panYSlider = slider({ label: 'Vertical offset', min: 0, max: 100, value: state.panY, format: (v) => `${v}%`, onInput: (v) => { state.panY = v; redraw(); } });
    const ringSlider = slider({ label: 'Border ring thickness', min: 0, max: 24, value: state.ringPx, format: (v) => `${v}px`, onInput: (v) => { state.ringPx = v; redraw(); } });
    const ringPick = colorInput(state.ringColor, ({ color, valid }) => { if (valid && color) { state.ringColor = formatHex(color); redraw(); } });
    const bgPick = colorInput(state.bg, ({ color, valid }) => { if (valid && color) { state.bg = formatHex(color); redraw(); } });

    const mainCanvas = el('canvas', { class: 'preview-canvas', style: { width: '200px', height: '200px' } });
    const mini48 = el('canvas', { width: 48, height: 48, style: { width: '48px', height: '48px' } });
    const mini96 = el('canvas', { width: 96, height: 96, style: { width: '96px', height: '96px' } });
    const previewRow = el('div', { class: 'preview-stage preview-stage--checker', style: { display: 'flex', gap: '20px', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' } }, mainCanvas, mini96, mini48);
    previewRow.hidden = true;

    const saveBtn = button('Download avatar PNG', saveOut, { variant: 'primary', icon: 'download' });
    const sendBtn = button('Send to tool', sendOut, { icon: 'arrowRight' });
    saveBtn.disabled = sendBtn.disabled = true;

    function drawTo(c, targetSize) {
      c.width = targetSize; c.height = targetSize;
      const g = c.getContext('2d');
      g.clearRect(0, 0, targetSize, targetSize);
      const rw = (state.ringPx / state.size) * targetSize;
      const rad = state.shape === 'circle' ? targetSize / 2 : targetSize * 0.22;

      g.save();
      g.beginPath();
      if (state.shape === 'circle') g.arc(targetSize / 2, targetSize / 2, Math.max(1, targetSize / 2 - rw / 2), 0, Math.PI * 2);
      else g.roundRect(rw / 2, rw / 2, targetSize - rw, targetSize - rw, rad);
      g.clip();

      g.fillStyle = state.bg;
      g.fillRect(0, 0, targetSize, targetSize);

      if (image) {
        const baseScale = Math.max(targetSize / image.width, targetSize / image.height);
        const s = baseScale * (state.zoom / 100);
        const dw = image.width * s;
        const dh = image.height * s;
        const dx = (targetSize - dw) * (state.panX / 100);
        const dy = (targetSize - dh) * (state.panY / 100);
        g.drawImage(image.source ?? image, dx, dy, dw, dh);
      }
      g.restore();

      if (rw > 0) {
        g.strokeStyle = state.ringColor;
        g.lineWidth = rw;
        g.beginPath();
        if (state.shape === 'circle') g.arc(targetSize / 2, targetSize / 2, Math.max(1, targetSize / 2 - rw / 2), 0, Math.PI * 2);
        else g.roundRect(rw / 2, rw / 2, targetSize - rw, targetSize - rw, rad);
        g.stroke();
      }
    }

    function redraw() {
      if (!image) return;
      drawTo(mainCanvas, state.size);
      drawTo(mini96, 96);
      drawTo(mini48, 48);
      previewRow.hidden = false;
      saveBtn.disabled = sendBtn.disabled = false;
    }

    async function open(file) {
      if (!file) return;
      const loaded = await loadImage(file);
      image?.close?.();
      image = loaded;
      fileName = fileStem(file.name);
      redraw();
    }

    async function saveOut() {
      if (!image) return;
      download(await canvasToBlob(mainCanvas, 'image/png', 1), `${fileName}-avatar-${state.size}.png`);
    }

    async function sendOut() {
      if (!image) return;
      const blob = await canvasToBlob(mainCanvas, 'image/png', 1);
      const { openSendFilesDialog } = await import('../app/chain.js');
      openSendFilesDialog([new File([blob], `${fileName}-avatar.png`, { type: 'image/png' })]);
    }

    const drop = fileDrop({ accept: 'image/*', multiple: false, label: 'Drop a portrait photo to crop into a profile avatar', onFiles: ([f]) => open(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Avatar crop & ring'),
        el('div', { class: 'grid-2' }, field('Shape', shapeSel), field('Export size', sizeSel)),
        el('div', { class: 'grid-3' }, zoomSlider, panXSlider, panYSlider),
        el('div', { class: 'grid-3' }, ringSlider, field('Ring color', ringPick.el), field('Backdrop (for PNGs)', bgPick.el))),
      el('div', { class: 'toolbar' }, saveBtn, sendBtn),
      previewRow,
    ));

    if (ctx.files?.[0]) open(ctx.files[0]);
    return () => image?.close?.();
  },
};
