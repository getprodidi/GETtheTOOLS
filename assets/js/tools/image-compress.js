import { el } from '../lib/dom.js';
import { FORMATS, drawToCanvas, encodeCanvas, sourceFormat } from '../lib/imaging.js';
import { fileStem } from '../lib/format.js';
import { field, numberInput, row, select, slider } from '../ui.js';
import { imageBatch } from '../lib/image-batch.js';

export default {
  mount(root, ctx) {
    const settings = { quality: 75, maxWidth: null, maxHeight: null, format: 'keep' };

    imageBatch(root, ctx, {
      label: 'Drop images here',
      hint: 'Each picture is re-encoded at the settings below. Lower quality and smaller dimensions mean smaller files.',
      zipName: 'compressed-images.zip',
      options: (process) => {
        const quality = slider({
          label: 'Quality', min: 10, max: 100, value: settings.quality, format: (value) => `${value}%`,
          onInput: (value) => {
            settings.quality = value;
            process();
          },
        });
        const width = numberInput('', { placeholder: 'Unchanged', min: 1, step: 1 });
        const height = numberInput('', { placeholder: 'Unchanged', min: 1, step: 1 });
        const onSize = () => {
          settings.maxWidth = Number(width.value) || null;
          settings.maxHeight = Number(height.value) || null;
          process();
        };
        width.addEventListener('input', onSize);
        height.addEventListener('input', onSize);
        const format = select([
          ['keep', 'Keep the original format'],
          ['jpeg', 'Convert to JPEG'],
          ['webp', 'Convert to WebP'],
          ['png', 'Convert to PNG'],
        ], settings.format, (value) => {
          settings.format = value;
          process();
        });
        return el('div', { class: 'stack' },
          quality,
          row(field('Format', format), field('Max width (px)', width), field('Max height (px)', height)),
          el('p', { class: 'field__hint' }, 'Quality affects JPEG and WebP only. A PNG stays lossless, so shrink it by converting to WebP or by reducing its dimensions.'));
      },
      encode: async (image, file) => {
        const format = settings.format === 'keep' ? (sourceFormat(file) ?? 'png') : settings.format;
        const canvas = drawToCanvas(image.source, image.width, image.height, {
          maxWidth: settings.maxWidth, maxHeight: settings.maxHeight,
        });
        const blob = await encodeCanvas(canvas, { format, quality: settings.quality / 100 });
        return { blob, name: `${fileStem(file.name)}-min.${FORMATS[format].ext}` };
      },
    });
  },
};
