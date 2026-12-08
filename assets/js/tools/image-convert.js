import { el } from '../lib/dom.js';
import { FORMATS, drawToCanvas, encodeCanvas, supportsWebp } from '../lib/imaging.js';
import { fileStem } from '../lib/format.js';
import { field, select, slider } from '../ui.js';
import { imageBatch } from '../lib/image-batch.js';

export default {
  mount(root, ctx) {
    const settings = { format: supportsWebp() ? 'webp' : 'png', quality: 85, background: '#ffffff' };

    imageBatch(root, ctx, {
      label: 'Drop images here',
      hint: 'Convert to PNG, JPEG or WebP. Transparent areas are kept except in JPEG, which has no transparency.',
      zipName: 'converted-images.zip',
      options: (process) => {
        const formats = [['png', 'PNG'], ['jpeg', 'JPEG']];
        if (supportsWebp()) formats.push(['webp', 'WebP']);
        const format = select(formats, settings.format, (value) => {
          settings.format = value;
          sync();
          process();
        });
        const quality = slider({
          label: 'Quality', min: 10, max: 100, value: settings.quality, format: (value) => `${value}%`,
          onInput: (value) => {
            settings.quality = value;
            process();
          },
        });
        const background = field('JPEG background', el('input', {
          class: 'input input--color', type: 'color', value: settings.background,
          onInput: (event) => {
            settings.background = event.target.value;
            process();
          },
        }), 'Fills transparent areas, since JPEG has none.');
        const sync = () => {
          quality.hidden = settings.format === 'png';
          background.hidden = settings.format !== 'jpeg';
        };
        sync();
        return el('div', { class: 'stack' }, field('Convert to', format), quality, background);
      },
      encode: async (image, file) => {
        const canvas = drawToCanvas(image.source, image.width, image.height);
        const blob = await encodeCanvas(canvas, { ...settings, quality: settings.quality / 100 });
        return { blob, name: `${fileStem(file.name)}.${FORMATS[settings.format].ext}` };
      },
    });
  },
};
