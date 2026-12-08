import { el } from '../lib/dom.js';
import { formatHex, parseColor } from '../lib/color.js';
import { canvasToBlob, loadImage, makeCanvas } from '../lib/imaging.js';
import { buildIcoFromPngs } from '../lib/text-extra.js';
import { createZip } from '../lib/zip.js';
import { busy, button, checkbox, codeBlock, colorInput, download, field, fileDrop, notice, slider, stack } from '../ui.js';

const PREVIEW_SIZES = [16, 32, 48, 64, 180];
const ZIP_PNG_SIZES = [16, 32, 48, 180, 192, 512];

function roundedRectPath(ctx2d, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx2d.beginPath();
  ctx2d.moveTo(x + rad, y);
  ctx2d.arcTo(x + w, y, x + w, y + h, rad);
  ctx2d.arcTo(x + w, y + h, x, y + h, rad);
  ctx2d.arcTo(x, y + h, x, y, rad);
  ctx2d.arcTo(x, y, x + w, y, rad);
  ctx2d.closePath();
}

export default {
  mount(root, ctx) {
    let sourceImg = null;
    const state = { radius: 18, padding: 8, useBg: false, bg: '#ffffff' };

    const radiusSlider = slider({ label: 'Corner radius', min: 0, max: 50, step: 2, value: state.radius, format: (v) => `${v}%`, onInput: (v) => { state.radius = v; renderPreviews(); } });
    const paddingSlider = slider({ label: 'Padding', min: 0, max: 25, step: 1, value: state.padding, format: (v) => `${v}%`, onInput: (v) => { state.padding = v; renderPreviews(); } });
    const bgToggle = checkbox('Fill background color', state.useBg, (on) => { state.useBg = on; renderPreviews(); });
    const bgColor = colorInput(state.bg, ({ color, valid }) => {
      if (valid && color) {
        state.bg = formatHex({ ...color, a: 1 });
        if (state.useBg) renderPreviews();
      }
    });

    const previewRow = el('div', { class: 'row' });
    const warnSlot = el('div');
    const htmlCode = codeBlock([
      '<link rel="icon" href="/favicon.ico" sizes="32x32">',
      '<link rel="icon" href="/favicon-32x32.png" type="image/png" sizes="32x32">',
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">',
      '<link rel="manifest" href="/site.webmanifest">',
    ].join('\n'));

    const icoBtn = button('Download favicon.ico', saveIco, { variant: 'primary', icon: 'download' });
    const zipBtn = button('Download all sizes (ZIP)', saveZip, { icon: 'download' });
    icoBtn.disabled = true;
    zipBtn.disabled = true;

    const work = stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Icon framing'),
        radiusSlider,
        paddingSlider,
        el('div', { class: 'grid-2' }, bgToggle, field('Background color', bgColor.el))),
      warnSlot,
      el('div', { class: 'panel' },
        el('h2', { class: 'panel__title' }, 'Size previews'),
        previewRow),
      el('div', { class: 'toolbar' }, icoBtn, zipBtn),
      field('HTML head snippet', htmlCode.el),
    );
    work.hidden = true;

    function drawIconCanvas(size) {
      const canvas = makeCanvas(size, size);
      const ctx2d = canvas.getContext('2d');
      const r = (size * state.radius) / 100;
      ctx2d.save();
      if (r > 0) {
        roundedRectPath(ctx2d, 0, 0, size, size, r);
        ctx2d.clip();
      }
      if (state.useBg && parseColor(state.bg)) {
        ctx2d.fillStyle = state.bg;
        ctx2d.fillRect(0, 0, size, size);
      }
      const pad = (size * state.padding) / 100;
      const box = Math.max(1, size - pad * 2);
      const scale = Math.min(box / sourceImg.width, box / sourceImg.height);
      const dw = sourceImg.width * scale;
      const dh = sourceImg.height * scale;
      ctx2d.imageSmoothingQuality = 'high';
      ctx2d.drawImage(sourceImg.source, (size - dw) / 2, (size - dh) / 2, dw, dh);
      ctx2d.restore();
      return canvas;
    }

    function renderPreviews() {
      if (!sourceImg) return;
      previewRow.replaceChildren(...PREVIEW_SIZES.map((size) => {
        const c = drawIconCanvas(size);
        c.style.width = `${Math.min(72, Math.max(24, size))}px`;
        c.style.height = `${Math.min(72, Math.max(24, size))}px`;
        c.style.border = '1px solid var(--line)';
        c.style.borderRadius = '4px';
        return el('div', { style: { display: 'grid', justifyItems: 'center', gap: '4px' } },
          c,
          el('span', { class: 'field__hint' }, `${size}px`));
      }));
    }

    async function load(file) {
      work.hidden = false;
      warnSlot.replaceChildren();
      try {
        const loaded = await loadImage(file);
        sourceImg?.close();
        sourceImg = loaded;
        icoBtn.disabled = false;
        zipBtn.disabled = false;
        renderPreviews();
      } catch (err) {
        warnSlot.replaceChildren(notice(err.message, 'error'));
      }
    }

    async function pngBytesFor(size) {
      const blob = await canvasToBlob(drawIconCanvas(size), 'image/png');
      return new Uint8Array(await blob.arrayBuffer());
    }

    async function saveIco() {
      if (!sourceImg) return;
      await busy(icoBtn, async () => {
        const entries = await Promise.all([16, 32, 48].map(async (size) => ({ size, bytes: await pngBytesFor(size) })));
        const ico = buildIcoFromPngs(entries);
        download(new Blob([ico], { type: 'image/x-icon' }), 'favicon.ico');
      });
    }

    async function saveZip() {
      if (!sourceImg) return;
      await busy(zipBtn, async () => {
        const pngs = new Map();
        for (const size of ZIP_PNG_SIZES) pngs.set(size, await pngBytesFor(size));
        const ico = buildIcoFromPngs([16, 32, 48].map((size) => ({ size, bytes: pngs.get(size) })));
        const manifest = JSON.stringify({
          name: 'Website',
          icons: [
            { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
          ],
        }, null, 2);

        const archive = await createZip([
          { path: 'favicon.ico', data: ico },
          { path: 'favicon-16x16.png', data: pngs.get(16) },
          { path: 'favicon-32x32.png', data: pngs.get(32) },
          { path: 'favicon-48x48.png', data: pngs.get(48) },
          { path: 'apple-touch-icon.png', data: pngs.get(180) },
          { path: 'android-chrome-192x192.png', data: pngs.get(192) },
          { path: 'android-chrome-512x512.png', data: pngs.get(512) },
          { path: 'site.webmanifest', data: manifest },
        ]);
        download(archive, 'favicons.zip');
      });
    }

    ctx.onCleanup(() => sourceImg?.close());
    const drop = fileDrop({
      accept: 'image/*', multiple: false,
      label: 'Drop a square logo or image here',
      hint: 'Generates favicon.ico plus standard 16 to 512 px PNG icons.',
      onFiles: ([file]) => load(file),
    });
    root.append(stack(drop.el, work));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
