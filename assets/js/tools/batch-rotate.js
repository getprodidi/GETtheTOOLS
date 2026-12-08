import { el } from '../lib/dom.js';
import { FORMATS, encodeCanvas, makeCanvas, sourceFormat } from '../lib/imaging.js';
import { fileStem } from '../lib/format.js';
import { imageBatch } from '../lib/image-batch.js';
import { checkbox, field, notice, select, slider } from '../ui.js';

const ANGLES = [
  ['0', 'No rotation'],
  ['90', '90 degrees clockwise'],
  ['180', '180 degrees'],
  ['270', '270 degrees clockwise'],
];

export default {
  mount(root, ctx) {
    const settings = { angle: '90', flipX: false, flipY: false, quality: 90 };

    imageBatch(root, ctx, {
      label: 'Drop images here to rotate or flip them',
      hint: 'Rotation and flipping can be combined. A quarter turn swaps the width and height.',
      zipName: 'rotated-images.zip',
      options: (process) => {
        const angle = select(ANGLES, settings.angle, (value) => {
          settings.angle = value;
          process();
        });
        const flipX = checkbox('Flip horizontally', settings.flipX, (on) => {
          settings.flipX = on;
          process();
        });
        const flipY = checkbox('Flip vertically', settings.flipY, (on) => {
          settings.flipY = on;
          process();
        });
        const quality = slider({
          label: 'Quality', min: 40, max: 100, value: settings.quality,
          format: (value) => `${value}%`,
          onInput: (value) => {
            settings.quality = value;
            process();
          },
        });
        return el('div', { class: 'stack' },
          field('Rotation', angle),
          el('div', { class: 'grid-2' }, flipX, flipY),
          quality,
          notice('The picture is rotated by redrawing it, not by writing an orientation flag, so every viewer shows the same result. Right angles are exact; there is no free angle or straightening.', 'info'));
      },
      encode: async (image, file) => {
        const angle = Number(settings.angle);
        const swap = angle === 90 || angle === 270;
        const width = swap ? image.height : image.width;
        const height = swap ? image.width : image.height;
        const canvas = makeCanvas(width, height);
        const context = canvas.getContext('2d');
        context.translate(width / 2, height / 2);
        context.scale(settings.flipX ? -1 : 1, settings.flipY ? -1 : 1);
        context.rotate((angle * Math.PI) / 180);
        context.drawImage(image.source, -image.width / 2, -image.height / 2, image.width, image.height);
        const format = sourceFormat(file) ?? 'png';
        const blob = await encodeCanvas(canvas, { format, quality: settings.quality / 100 });
        const tag = [angle ? `r${angle}` : '', settings.flipX ? 'flipx' : '', settings.flipY ? 'flipy' : ''].filter(Boolean).join('-') || 'copy';
        return { blob, name: `${fileStem(file.name)}-${tag}.${FORMATS[format].ext}` };
      },
    });
  },
};
