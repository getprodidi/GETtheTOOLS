import { el } from '../lib/dom.js';
import { formatHex } from '../lib/color.js';
import { fileStem } from '../lib/format.js';
import { canvasToBlob, loadImage, makeCanvas } from '../lib/imaging.js';
import { createZip } from '../lib/zip.js';
import { busy, button, checkbox, colorInput, download, field, fileDrop, notice, slider, stack, table } from '../ui.js';

// Apple App Icon set sizes, as pixel size, file name and the slot it fills.
const IOS = [
  [20, 'AppIcon-20@1x.png', 'iPhone notification 1x'],
  [40, 'AppIcon-20@2x.png', 'iPhone notification 2x'],
  [60, 'AppIcon-20@3x.png', 'iPhone notification 3x'],
  [29, 'AppIcon-29@1x.png', 'iPad settings 1x'],
  [58, 'AppIcon-29@2x.png', 'iPhone settings 2x'],
  [87, 'AppIcon-29@3x.png', 'iPhone settings 3x'],
  [40, 'AppIcon-40@1x.png', 'iPad spotlight 1x'],
  [80, 'AppIcon-40@2x.png', 'iPhone spotlight 2x'],
  [120, 'AppIcon-40@3x.png', 'iPhone spotlight 3x'],
  [120, 'AppIcon-60@2x.png', 'iPhone app 2x'],
  [180, 'AppIcon-60@3x.png', 'iPhone app 3x'],
  [76, 'AppIcon-76@1x.png', 'iPad app 1x'],
  [152, 'AppIcon-76@2x.png', 'iPad app 2x'],
  [167, 'AppIcon-83.5@2x.png', 'iPad Pro app 2x'],
  [1024, 'AppIcon-1024@1x.png', 'App Store listing'],
];

const ANDROID = [
  [48, 'mipmap-mdpi/ic_launcher.png', 'mdpi launcher'],
  [72, 'mipmap-hdpi/ic_launcher.png', 'hdpi launcher'],
  [96, 'mipmap-xhdpi/ic_launcher.png', 'xhdpi launcher'],
  [144, 'mipmap-xxhdpi/ic_launcher.png', 'xxhdpi launcher'],
  [192, 'mipmap-xxxhdpi/ic_launcher.png', 'xxxhdpi launcher'],
  [512, 'play-store-512.png', 'Google Play listing'],
];

const PREVIEW_SIZES = [192, 120, 87, 60, 48, 29];

const README = [
  'App icon set made with GETtheTOOLS.',
  '',
  'iOS: open Assets.xcassets/AppIcon.appiconset in Xcode and drop the files from ios/ onto it.',
  'Android: copy each mipmap folder from android/ into app/src/main/res/.',
  'Google Play: upload android/play-store-512.png in the store listing.',
  '',
  'All files are square PNGs. Sizes follow the Apple App Icon set and the Android launcher densities.',
].join('\n');

export default {
  mount(root, ctx) {
    const state = { padding: 8, fill: true, background: '#ffffff' };
    let source = null;
    let file = null;

    const previewGrid = el('div', { class: 'thumb-grid' });
    const caption = el('p', { class: 'muted' });
    const warnSlot = el('div');
    const zipBtn = button('Download icon set (ZIP)', saveZip, { variant: 'primary', icon: 'download' });
    zipBtn.disabled = true;
    const work = el('div', { class: 'stack' }, previewGrid, caption, warnSlot);
    work.hidden = true;

    function iconCanvas(px) {
      const canvas = makeCanvas(px, px);
      const context = canvas.getContext('2d');
      if (state.fill) {
        context.fillStyle = state.background;
        context.fillRect(0, 0, px, px);
      }
      const pad = (px * state.padding) / 100;
      const box = Math.max(1, px - pad * 2);
      const scale = Math.min(box / source.width, box / source.height);
      const width = source.width * scale;
      const height = source.height * scale;
      context.imageSmoothingQuality = 'high';
      context.drawImage(source.source, (px - width) / 2, (px - height) / 2, width, height);
      return canvas;
    }

    function renderPreviews() {
      if (!source) return;
      previewGrid.replaceChildren(...PREVIEW_SIZES.map((px) => {
        const canvas = iconCanvas(px);
        const shown = Math.min(px, 64);
        canvas.style.width = `${shown}px`;
        canvas.style.height = `${shown}px`;
        return el('figure', { style: { display: 'grid', justifyItems: 'center', gap: '4px', margin: '0' } },
          canvas,
          el('figcaption', { class: 'field__hint' }, `${px} px`));
      }));
      caption.textContent = `${file.name} · ${source.width} × ${source.height} px source`;
    }

    function rows() {
      return [
        ...IOS.map(([px, name, use]) => [name, `${px} × ${px}`, use,
          button('PNG', () => saveOne(px, name), { size: 'sm', icon: 'download', 'aria-label': `Download ${name}` })]),
        ...ANDROID.map(([px, path, use]) => [path, `${px} × ${px}`, use,
          button('PNG', () => saveOne(px, path.split('/').pop()), { size: 'sm', icon: 'download', 'aria-label': `Download ${use}` })]),
      ];
    }

    async function saveOne(px, name) {
      if (!source) return;
      const blob = await canvasToBlob(iconCanvas(px), 'image/png');
      download(blob, name);
    }

    async function bytesFor(px) {
      const blob = await canvasToBlob(iconCanvas(px), 'image/png');
      return new Uint8Array(await blob.arrayBuffer());
    }

    async function saveZip() {
      if (!source) return;
      await busy(zipBtn, async () => {
        const cache = new Map();
        const bytes = async (px) => {
          if (!cache.has(px)) cache.set(px, await bytesFor(px));
          return cache.get(px);
        };
        const entries = [{ path: 'readme.txt', data: README }];
        for (const [px, name] of IOS) entries.push({ path: `ios/${name}`, data: await bytes(px) });
        for (const [px, path] of ANDROID) entries.push({ path: `android/${path}`, data: await bytes(px) });
        const archive = await createZip(entries);
        download(archive, `${fileStem(file.name)}-app-icons.zip`);
      });
    }

    async function load(next) {
      warnSlot.replaceChildren();
      try {
        const loaded = await loadImage(next);
        source?.close();
        source = loaded;
        file = next;
        work.hidden = false;
        zipBtn.disabled = false;
        setSizesEnabled(true);
        renderPreviews();
      } catch (error) {
        warnSlot.replaceChildren(notice(error.message, 'error'));
      }
    }

    const padding = slider({
      label: 'Padding', min: 0, max: 25, step: 1, value: state.padding,
      format: (value) => `${value}% of the icon`,
      onInput: (value) => { state.padding = value; renderPreviews(); },
    });
    const fill = checkbox('Fill the background, so the icon has no transparency', state.fill, (on) => {
      state.fill = on;
      renderPreviews();
    });
    const background = colorInput(state.background, ({ valid, color }) => {
      if (valid) {
        state.background = formatHex(color).slice(0, 7);
        if (state.fill) renderPreviews();
      }
    });

    const options = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Icon framing'),
      padding,
      el('div', { class: 'grid-2' }, fill, field('Background colour', background.el)),
      notice('Apple rejects icons with transparency, so keep the fill on for the iOS set. Android accepts transparency if you turn it off.', 'info'));

    const sizes = el('div', { class: 'panel' },
      el('h2', { class: 'panel__title' }, 'Files in the ZIP'),
      table(['File', 'Pixels', 'Where it goes', 'Download'], rows()));
    const sizeButtons = [...sizes.querySelectorAll('button')];
    const setSizesEnabled = (on) => sizeButtons.forEach((node) => { node.disabled = !on; });
    setSizesEnabled(false);

    ctx.onCleanup(() => source?.close());

    const drop = fileDrop({
      accept: 'image/*',
      multiple: false,
      label: 'Drop a square image or logo here',
      hint: 'One picture is resized into every iOS App Icon slot and Android launcher density.',
      onFiles: ([next]) => next && load(next),
    });

    root.append(stack(drop.el, options, work, el('div', { class: 'toolbar' }, zipBtn), sizes));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
