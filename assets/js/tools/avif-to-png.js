import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { drawToCanvas, encodeCanvas } from '../lib/imaging.js';
import { imageBatch } from '../lib/image-batch.js';
import { checkbox, field, notice } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = { flatten: false };

    imageBatch(root, ctx, {
      label: 'Drop AVIF images here',
      hint: 'One file or a whole folder. PNG keeps transparency and writes the pixels without loss.',
      zipName: 'avif-to-png.zip',
      options: (process) => {
        const flatten = checkbox('Fill transparent areas with white', settings.flatten, (on) => {
          settings.flatten = on;
          process();
        });
        return el('div', { class: 'stack' },
          field('Transparency', flatten, 'Leave this off to keep the alpha channel in the PNG.'),
          notice('AVIF can carry HDR and wide-gamut colour. The canvas redraws it in 8-bit sRGB, so very bright highlights can clip.', 'info'));
      },
      encode: async (image, file) => {
        const canvas = drawToCanvas(image.source, image.width, image.height, settings.flatten ? { background: '#ffffff' } : {});
        const blob = await encodeCanvas(canvas, { format: 'png' });
        return { blob, name: `${fileStem(file.name)}.png` };
      },
    });
  },
};
