import { el } from '../lib/dom.js';
import { formatHex, formatHsl, formatRgb } from '../lib/color.js';
import { fileStem } from '../lib/format.js';
import { drawToCanvas, loadImage } from '../lib/imaging.js';
import { extractPalette } from '../lib/palette.js';
import { copyWithToast, field, fileDrop, resultActions, segmented, slider, stack, textarea, toast } from '../ui.js';

export default {
  mount(root, ctx) {
    let colorCount = 6;
    let exportFormat = 'css';
    let currentImage = null;
    let currentFile = null;
    let palette = [];

    const previewImg = el('img', { alt: 'Source image', style: { maxHeight: '200px', width: 'auto', borderRadius: '6px', border: '1px solid var(--line)' } });
    let previewUrl = '';
    const swatches = el('div', { class: 'swatches' });
    const output = textarea({ readOnly: true, rows: 7, class: 'textarea textarea--output textarea--mono', 'aria-label': 'Exported palette' });
    const actions = resultActions({
      getText: () => output.value,
      filename: () => `${currentFile ? fileStem(currentFile.name) : 'palette'}.${exportFormat === 'json' ? 'json' : exportFormat === 'css' ? 'css' : 'txt'}`,
    });

    const countSlider = slider({
      label: 'Colors to extract', min: 3, max: 12, step: 1, value: colorCount,
      format: (v) => `${v}`,
      onInput: (v) => { colorCount = v; extract(); },
    });

    const workspace = stack(
      previewImg,
      countSlider,
      swatches,
      el('p', { class: 'field__hint' }, 'Click any swatch to copy its hex code.'),
      segmented('img-pal-fmt', [['css', 'CSS variables'], ['json', 'JSON'], ['hex', 'Hex list']], exportFormat, (v) => {
        exportFormat = v;
        renderExport();
      }, { label: 'Export format' }),
      field('Palette export', output),
      actions.el,
    );
    workspace.hidden = true;

    function renderExport() {
      if (!palette.length) {
        output.value = '';
        actions.sync();
        return;
      }
      if (exportFormat === 'json') {
        output.value = JSON.stringify(palette.map((c, index) => ({
          name: `color-${index + 1}`,
          hex: formatHex({ ...c, a: 1 }),
          rgb: formatRgb({ ...c, a: 1 }),
          hsl: formatHsl({ ...c, a: 1 }),
          share: Number((c.share * 100).toFixed(1)),
        })), null, 2);
      } else if (exportFormat === 'hex') {
        output.value = palette.map((c) => formatHex({ ...c, a: 1 })).join('\n');
      } else {
        output.value = `:root {\n${palette.map((c, i) => `  --color-${i + 1}: ${formatHex({ ...c, a: 1 })};`).join('\n')}\n}`;
      }
      actions.sync();
    }

    function extract() {
      if (!currentImage) return;
      const canvas = drawToCanvas(currentImage.source, currentImage.width, currentImage.height, { maxWidth: 200, maxHeight: 200 });
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      palette = extractPalette(data, colorCount);

      swatches.replaceChildren(...palette.map((color) => {
        const hex = formatHex({ ...color, a: 1 });
        const pct = `${(color.share * 100).toFixed(1)}%`;
        return el('button', {
          type: 'button',
          class: 'swatch-card',
          onClick: () => copyWithToast(hex),
        },
        el('span', { class: 'swatch-card__color', style: { background: hex } }),
        el('span', { class: 'swatch-card__hex' }, hex),
        el('span', { class: 'swatch-card__meta' }, `${pct} · ${formatRgb({ ...color, a: 1 })}`));
      }));
      renderExport();
    }

    async function openFile(file) {
      try {
        const loaded = await loadImage(file);
        currentImage?.close();
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        currentImage = loaded;
        currentFile = file;
        previewUrl = URL.createObjectURL(file);
        previewImg.src = previewUrl;
        workspace.hidden = false;
        extract();
      } catch (err) {
        toast(err.message, 'error');
      }
    }

    const drop = fileDrop({
      accept: 'image/*',
      multiple: false,
      label: 'Drop an image here',
      hint: 'Extracts dominant colors using median-cut quantization on your device.',
      buttonLabel: 'Choose an image',
      onFiles: ([file]) => openFile(file),
    });

    root.append(stack(drop.el, workspace));
    ctx.onCleanup(() => {
      currentImage?.close();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    });
    if (ctx.files.length) openFile(ctx.files[0]);
  },
};
