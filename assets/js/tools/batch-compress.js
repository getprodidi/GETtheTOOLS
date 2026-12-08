import { el } from '../lib/dom.js';
import { FORMATS, drawToCanvas, encodeCanvas, sourceFormat } from '../lib/imaging.js';
import { fileStem } from '../lib/format.js';
import { imageBatch } from '../lib/image-batch.js';
import { field, notice, numberInput, row, select, slider } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = { quality: 70, format: 'keep', longest: null };

    imageBatch(root, ctx, {
      label: 'Drop a folder of images here',
      hint: 'Every picture is re-encoded at the quality and size limit below. The list shows the old and new file size.',
      zipName: 'compressed-images.zip',
      options: (process) => {
        const quality = slider({
          label: 'Quality', min: 10, max: 100, value: settings.quality,
          format: (value) => `${value}%`,
          onInput: (value) => {
            settings.quality = value;
            process();
          },
        });
        const format = select([
          ['keep', 'Keep the original format'],
          ['jpeg', 'Convert to JPEG'],
          ['webp', 'Convert to WebP'],
        ], settings.format, (value) => {
          settings.format = value;
          process();
        });
        const longest = numberInput('', {
          min: 16,
          step: 1,
          placeholder: 'Unchanged',
          onInput: () => {
            settings.longest = Number(longest.value) || null;
            process();
          },
        });
        return el('div', { class: 'stack' },
          quality,
          row(field('Format', format), field('Longest edge (px)', longest)),
          notice('Quality affects JPEG and WebP only. PNG is lossless, so lower the longest edge or convert it to WebP to make it smaller.', 'info'),
          notice('Every output is redrawn on a canvas, so EXIF, colour profiles and other metadata are dropped and the camera orientation is baked into the pixels.', 'info'));
      },
      encode: async (image, file) => {
        const format = settings.format === 'keep' ? (sourceFormat(file) ?? 'png') : settings.format;
        const canvas = drawToCanvas(image.source, image.width, image.height, {
          maxWidth: settings.longest,
          maxHeight: settings.longest,
        });
        const blob = await encodeCanvas(canvas, { format, quality: settings.quality / 100 });
        return { blob, name: `${fileStem(file.name)}-compressed.${FORMATS[format].ext}` };
      },
    });
  },
};
