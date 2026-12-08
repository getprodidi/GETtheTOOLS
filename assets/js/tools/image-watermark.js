import { openSendFilesDialog } from '../app/chain.js';
import { formatRgb, parseColor } from '../lib/color.js';
import { el } from '../lib/dom.js';
import { fileExt, fileStem, formatBytes, randomId } from '../lib/format.js';
import { FORMATS, encodeCanvas, loadImage, makeCanvas } from '../lib/imaging.js';
import { createZip } from '../lib/zip.js';
import { busy, button, colorInput, download, field, fileDrop, notice, pickFiles, segmented, select, slider, stack, textInput } from '../ui.js';

const POSITIONS = [
  ['bottom-right', 'Bottom right'],
  ['bottom-center', 'Bottom center'],
  ['bottom-left', 'Bottom left'],
  ['center', 'Center'],
  ['top-left', 'Top left'],
  ['top-center', 'Top center'],
  ['top-right', 'Top right'],
  ['tile', 'Tile across image'],
];

export default {
  mount(root, ctx) {
    const items = [];
    let logoImg = null;
    let logoName = '';
    const state = {
      kind: 'text',
      text: 'GETtheTOOLS Watermark',
      position: 'bottom-right',
      size: 6,
      opacity: 45,
      angle: 0,
      color: parseColor('#ffffff'),
      format: 'png',
    };

    const previewCanvas = el('canvas', { 'aria-label': 'Watermark preview' });
    const previewStage = el('div', { class: 'canvas-stage' }, previewCanvas);
    const list = el('ul', { class: 'file-list' });
    const logoNote = el('span', { class: 'field__hint' }, 'No logo chosen yet.');
    const warnSlot = el('div');

    const textIn = textInput(state.text, { placeholder: 'Watermark text', onInput: () => { state.text = textIn.value; renderPreview(); } });
    const logoBtn = button('Choose logo image', async () => {
      const [file] = await pickFiles({ accept: 'image/*' });
      if (!file) return;
      try {
        const loaded = await loadImage(file);
        logoImg?.close();
        logoImg = loaded;
        logoName = file.name;
        logoNote.textContent = `Logo: ${file.name} (${loaded.width} × ${loaded.height}).`;
        renderPreview();
      } catch (err) {
        warnSlot.replaceChildren(notice(err.message, 'error'));
      }
    }, { icon: 'image' });

    const textRow = field('Watermark text', textIn);
    const logoRow = field('Logo overlay', el('div', { class: 'stack' }, el('div', { class: 'toolbar' }, logoBtn), logoNote));
    logoRow.hidden = true;

    const kindSeg = segmented('wm-kind', [['text', 'Text watermark'], ['logo', 'Image logo']], state.kind, (v) => {
      state.kind = v;
      textRow.hidden = v !== 'text';
      logoRow.hidden = v !== 'logo';
      renderPreview();
    }, { label: 'Watermark type' });

    const posSel = select(POSITIONS, state.position, (v) => { state.position = v; renderPreview(); });
    const fmtSel = select([['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP']], state.format, (v) => { state.format = v; });
    const sizeSlider = slider({ label: 'Size', min: 2, max: 35, step: 1, value: state.size, format: (v) => `${v}%`, onInput: (v) => { state.size = v; renderPreview(); } });
    const opacitySlider = slider({ label: 'Opacity', min: 5, max: 100, step: 5, value: state.opacity, format: (v) => `${v}%`, onInput: (v) => { state.opacity = v; renderPreview(); } });
    const angleSlider = slider({ label: 'Angle', min: -90, max: 90, step: 5, value: state.angle, format: (v) => `${v}°`, onInput: (v) => { state.angle = v; renderPreview(); } });
    const colorPick = colorInput('#ffffff', ({ color, valid }) => {
      if (valid && color) {
        state.color = color;
        renderPreview();
      }
    });

    const exportBtn = button('Apply watermark and download', exportAll, { variant: 'primary', icon: 'download' });
    const chainBtn = button('Send to tool', sendAll, { icon: 'arrowRight' });
    exportBtn.disabled = true;
    chainBtn.disabled = true;

    const work = stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Watermark options'),
        kindSeg,
        textRow,
        logoRow,
        el('div', { class: 'grid-3' },
          field('Placement', posSel),
          field('Output format', fmtSel),
          field('Text color', colorPick.el)),
        sizeSlider,
        opacitySlider,
        angleSlider),
      warnSlot,
      previewStage,
      list,
      el('div', { class: 'toolbar' }, exportBtn, chainBtn),
    );
    work.hidden = true;

    function stampCanvas(img) {
      const canvas = makeCanvas(img.width, img.height);
      const ctx2d = canvas.getContext('2d');
      ctx2d.drawImage(img.source, 0, 0, img.width, img.height);
      const shortSide = Math.min(img.width, img.height);
      const margin = Math.max(12, shortSide * 0.04);
      const rad = (state.angle * Math.PI) / 180;

      ctx2d.save();
      ctx2d.globalAlpha = state.opacity / 100;

      const drawAt = (cx, cy) => {
        ctx2d.save();
        ctx2d.translate(cx, cy);
        ctx2d.rotate(rad);
        if (state.kind === 'logo' && logoImg) {
          const targetW = Math.max(16, shortSide * (state.size / 100) * 1.8);
          const targetH = targetW * (logoImg.height / logoImg.width);
          ctx2d.drawImage(logoImg.source, -targetW / 2, -targetH / 2, targetW, targetH);
        } else if (state.text.trim()) {
          const px = Math.max(14, Math.round(shortSide * (state.size / 100)));
          ctx2d.font = `600 ${px}px sans-serif`;
          ctx2d.textAlign = 'center';
          ctx2d.textBaseline = 'middle';
          ctx2d.fillStyle = formatRgb({ ...state.color, a: 1 });
          ctx2d.fillText(state.text, 0, 0);
        }
        ctx2d.restore();
      };

      if (state.position === 'tile') {
        for (const xf of [0.2, 0.5, 0.8]) {
          for (const yf of [0.22, 0.5, 0.78]) drawAt(img.width * xf, img.height * yf);
        }
      } else {
        const boxW = state.kind === 'logo' && logoImg
          ? shortSide * (state.size / 100) * 1.8
          : Math.max(60, state.text.length * shortSide * (state.size / 100) * 0.55);
        const boxH = state.kind === 'logo' && logoImg
          ? boxW * (logoImg.height / logoImg.width)
          : shortSide * (state.size / 100);
        const col = state.position.endsWith('left') ? margin + boxW / 2
          : state.position.endsWith('right') ? img.width - margin - boxW / 2
            : img.width / 2;
        const rowY = state.position.startsWith('top') ? margin + boxH / 2
          : state.position.startsWith('bottom') ? img.height - margin - boxH / 2
            : img.height / 2;
        drawAt(col, rowY);
      }

      ctx2d.restore();
      return canvas;
    }

    function renderPreview() {
      const valid = items.some((it) => it.image) && (state.kind === 'text' ? Boolean(state.text.trim()) : Boolean(logoImg));
      exportBtn.disabled = !valid;
      chainBtn.disabled = !valid;
      const first = items.find((it) => it.image);
      if (!first) return;
      const rendered = stampCanvas(first.image);
      previewCanvas.width = rendered.width;
      previewCanvas.height = rendered.height;
      previewCanvas.getContext('2d').drawImage(rendered, 0, 0);
    }

    function paintList() {
      list.replaceChildren(...items.map((item) => el('li', { class: `file-row${item.error ? ' is-error' : ''}` },
        item.preview,
        el('div', { class: 'file-row__body' },
          el('span', { class: 'file-row__name' }, item.file.name),
          el('span', { class: 'file-row__meta' }, item.error || `${formatBytes(item.file.size)}${item.image ? ` · ${item.image.width} × ${item.image.height}` : ' · Reading…'}`)),
        el('div', { class: 'file-row__actions' },
          button('', () => {
            items.splice(items.indexOf(item), 1);
            item.image?.close();
            URL.revokeObjectURL(item.preview.src);
            paintList();
            renderPreview();
          }, { size: 'sm', icon: 'trash', title: 'Remove', 'aria-label': `Remove ${item.file.name}` })))));
      exportBtn.textContent = items.length > 1 ? 'Watermark all and download ZIP' : 'Apply watermark and download';
    }

    async function add(incoming) {
      work.hidden = false;
      warnSlot.replaceChildren();
      for (const file of incoming) {
        const entry = { id: randomId(), file, image: null, error: null, preview: el('img', { class: 'thumb', alt: '' }) };
        entry.preview.src = URL.createObjectURL(file);
        items.push(entry);
        paintList();
        try {
          entry.image = await loadImage(file);
        } catch (err) {
          entry.error = err.message;
        }
        paintList();
        renderPreview();
      }
    }

    async function buildOutputs() {
      const ready = items.filter((it) => it.image);
      const ext = FORMATS[state.format].ext;
      const out = [];
      for (const item of ready) {
        const canvas = stampCanvas(item.image);
        const blob = await encodeCanvas(canvas, { format: state.format, quality: 0.9 });
        const name = `${fileStem(item.file.name)}-watermarked.${ext || fileExt(item.file.name) || 'png'}`;
        out.push({ name, blob });
      }
      return out;
    }

    async function exportAll() {
      await busy(exportBtn, async () => {
        const out = await buildOutputs();
        if (out.length === 1) {
          download(out[0].blob, out[0].name);
        } else if (out.length > 1) {
          const zip = await createZip(out.map((item) => ({ path: item.name, data: item.blob })));
          download(zip, 'watermarked-images.zip');
        }
      });
    }

    async function sendAll() {
      await busy(chainBtn, async () => {
        const out = await buildOutputs();
        if (!out.length) return;
        const files = out.map((item) => new File([item.blob], item.name, { type: item.blob.type || 'image/png' }));
        openSendFilesDialog(files);
      });
    }

    ctx.onCleanup(() => {
      logoImg?.close();
      for (const item of items) {
        URL.revokeObjectURL(item.preview.src);
        item.image?.close();
      }
    });

    const drop = fileDrop({
      accept: 'image/*',
      label: 'Drop images here to add a watermark',
      hint: 'Supports PNG, JPEG, WebP and SVG source pictures.',
      onFiles: add,
    });
    root.append(stack(drop.el, work));
    if (ctx.files.length) add(ctx.files);
  },
};
