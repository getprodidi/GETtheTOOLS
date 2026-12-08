import { el } from '../lib/dom.js';
import { formatHex } from '../lib/color.js';
import { fileStem } from '../lib/format.js';
import { drawToCanvas, encodeCanvas } from '../lib/imaging.js';
import { imageBatch } from '../lib/image-batch.js';
import { colorInput, field, notice, slider } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = { quality: 90, background: '#ffffff' };

    imageBatch(root, ctx, {
      label: 'Drop AVIF images here',
      hint: 'One file or a whole folder. Decoding uses the browser, so AVIF support depends on the browser version.',
      zipName: 'avif-to-jpg.zip',
      options: (process) => {
        const quality = slider({
          label: 'JPEG quality', min: 30, max: 100, value: settings.quality,
          format: (value) => `${value}%`,
          onInput: (value) => {
            settings.quality = value;
            process();
          },
        });
        const background = colorInput(settings.background, ({ valid, color }) => {
          if (valid) {
            settings.background = formatHex(color).slice(0, 7);
            process();
          }
        });
        return el('div', { class: 'stack' },
          quality,
          field('Background for transparent areas', background.el, 'JPEG cannot store transparency, so these areas get this colour.'),
          notice('AVIF can carry HDR and wide-gamut colour. The canvas redraws it in 8-bit sRGB, so very bright highlights can clip.', 'info'));
      },
      encode: async (image, file) => {
        const canvas = drawToCanvas(image.source, image.width, image.height, { background: settings.background });
        const blob = await encodeCanvas(canvas, {
          format: 'jpeg',
          quality: settings.quality / 100,
          background: settings.background,
        });
        return { blob, name: `${fileStem(file.name)}.jpg` };
      },
    });
  },
};
