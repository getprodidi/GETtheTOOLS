import { el, qs } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { canvasToBlob, supportsFilter } from '../lib/imaging.js';
import { formatBytes } from '../lib/format.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, busy, checkbox, download, notice, segmented, slider, stack, toast } from '../ui.js';

const PRESETS = {
  balanced: { scale: 1.5, quality: 60, grayscale: false },
  strong: { scale: 1, quality: 40, grayscale: false },
};

function toGrayscale(canvas) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (supportsFilter) {
    context.filter = 'grayscale(1)';
    context.drawImage(canvas, 0, 0);
    context.filter = 'none';
    return;
  }
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    data[i] = data[i + 1] = data[i + 2] = luma;
  }
  context.putImageData(new ImageData(data, canvas.width, canvas.height), 0, 0);
}

export default {
  mount(root, ctx) {
    const state = { pdf: null, preset: 'balanced', ...PRESETS.balanced };
    const work = stack();
    work.hidden = true;
    const original = el('p', { class: 'muted' });
    const result = stack();
    const progress = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const compress = button('Compress PDF', run, { variant: 'primary', icon: 'check' });

    const scaleSlider = slider({
      label: 'Resolution', min: 0.5, max: 3, step: 0.25, value: state.scale,
      format: (value) => `${Math.round(value * 72)} dpi`,
      onInput: (value) => { state.scale = value; },
    });
    const qualitySlider = slider({
      label: 'JPEG quality', min: 20, max: 90, value: state.quality, format: (value) => `${value}%`,
      onInput: (value) => { state.quality = value; },
    });
    const grayToggle = checkbox('Black and white', false, (on) => { state.grayscale = on; });
    const custom = stack(
      el('p', { class: 'field__hint' }, 'Lower resolution and quality make a smaller file and a blurrier page. Keep 108 dpi or more for text.'),
      scaleSlider, qualitySlider, grayToggle);

    const sync = () => {
      custom.hidden = state.preset !== 'custom';
      compress.disabled = !state.pdf;
      qs('input', scaleSlider).value = state.scale;
      qs('output', scaleSlider).textContent = `${Math.round(state.scale * 72)} dpi`;
      qs('input', qualitySlider).value = state.quality;
      qs('output', qualitySlider).textContent = `${state.quality}%`;
      qs('input', grayToggle).checked = state.grayscale;
    };

    const presetSwitch = segmented('compress-preset', [['balanced', 'Balanced'], ['strong', 'Strong'], ['custom', 'Custom']], state.preset, (value) => {
      state.preset = value;
      if (PRESETS[value]) Object.assign(state, PRESETS[value]);
      sync();
    }, { label: 'Compression' });

    const load = async (file) => {
      state.pdf?.viewer.destroy();
      state.pdf = null;
      result.replaceChildren();
      progress.textContent = '';
      work.hidden = false;
      original.textContent = `Opening ${file.name}…`;
      sync();
      try {
        state.pdf = await openPdf(file);
      } catch (err) {
        work.hidden = true;
        toast(err.message, 'error');
        return;
      }
      original.textContent = `${file.name}: ${state.pdf.pageCount} ${state.pdf.pageCount === 1 ? 'page' : 'pages'}, ${formatBytes(file.size)}.`;
      sync();
    };

    async function run() {
      const pdf = state.pdf;
      await busy(compress, async () => {
        const PDFLib = await getPdfLib();
        const rebuilt = await PDFLib.PDFDocument.create();
        for (let number = 1; number <= pdf.pageCount; number += 1) {
          progress.textContent = `Drawing page ${number} of ${pdf.pageCount}…`;
          const canvas = await renderPage(pdf, number, { scale: state.scale });
          if (state.grayscale) toGrayscale(canvas);
          const jpeg = await canvasToBlob(canvas, 'image/jpeg', state.quality / 100);
          const image = await rebuilt.embedJpg(new Uint8Array(await jpeg.arrayBuffer()));
          const page = rebuilt.addPage([canvas.width / state.scale, canvas.height / state.scale]);
          page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
        }
        const blob = await pdfBlob(rebuilt);
        progress.textContent = '';
        const difference = blob.size - pdf.file.size;
        const percent = pdf.file.size ? Math.round((difference / pdf.file.size) * 100) : 0;
        const save = button('Download compressed PDF', () => download(blob, pdfName(pdf.name, 'compressed')), { variant: 'primary', icon: 'download' });
        result.replaceChildren(
          el('p', { class: 'unit-result' },
            formatBytes(blob.size),
            el('span', { class: 'unit-result__from' }, `instead of ${formatBytes(pdf.file.size)} (${percent > 0 ? '+' : '−'}${Math.abs(percent)}%)`)),
          percent >= 0 && notice('The compressed copy is not smaller. This PDF is already efficient; try the Strong preset or a lower resolution.', 'warn'),
          save);
      });
      sync();
    }

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here' });
    work.append(original, presetSwitch, custom, compress, progress, result);
    root.append(stack(drop.el, work));
    ctx.onCleanup(() => state.pdf?.viewer.destroy());
    if (ctx.files.length) load(ctx.files[0]);
  },
};
