import { el } from '../lib/dom.js';
import { formatHex } from '../lib/color.js';
import { FORMATS, drawToCanvas, encodeCanvas, sourceFormat, supportsWebp } from '../lib/imaging.js';
import { fileStem } from '../lib/format.js';
import { imageBatch } from '../lib/image-batch.js';
import { checkbox, colorInput, field, notice, select, slider } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = {
      format: supportsWebp() ? 'webp' : 'jpeg',
      quality: 85,
      background: '#ffffff',
      keepSame: true,
    };

    imageBatch(root, ctx, {
      label: 'Drop images here to convert',
      hint: 'Everything in the list is written in one format. Files already in that format can be left untouched.',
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
          label: 'Quality', min: 10, max: 100, value: settings.quality,
          format: (value) => `${value}%`,
          onInput: (value) => {
            settings.quality = value;
            process();
          },
        });
        const background = field('JPEG background', colorInput(settings.background, ({ valid, color }) => {
          if (valid) {
            settings.background = formatHex(color).slice(0, 7);
            process();
          }
        }).el, 'Fills transparent areas, since JPEG has none.');
        const keepSame = checkbox('Leave files that already use this format untouched', settings.keepSame, (on) => {
          settings.keepSame = on;
          process();
        });
        const sync = () => {
          quality.hidden = settings.format === 'png';
          background.hidden = settings.format !== 'jpeg';
        };
        sync();
        return el('div', { class: 'stack' },
          field('Convert to', format),
          quality,
          background,
          keepSame,
          notice('Converting through a canvas drops metadata and animation: an animated GIF or WebP keeps only its first frame.', 'info'));
      },
      encode: async (image, file) => {
        if (settings.keepSame && sourceFormat(file) === settings.format) {
          return { blob: file, name: file.name };
        }
        const canvas = drawToCanvas(image.source, image.width, image.height, {
          background: settings.format === 'jpeg' ? settings.background : undefined,
        });
        const blob = await encodeCanvas(canvas, {
          format: settings.format,
          quality: settings.quality / 100,
          background: settings.background,
        });
        return { blob, name: `${fileStem(file.name)}.${FORMATS[settings.format].ext}` };
      },
    });
  },
};
