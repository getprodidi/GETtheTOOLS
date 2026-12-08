import { el } from '../lib/dom.js';
import { FORMATS, encodeCanvas, makeCanvas, sourceFormat } from '../lib/imaging.js';
import { fileStem } from '../lib/format.js';
import { cropRect } from '../lib/batch-01-imagekit.js';
import { imageBatch } from '../lib/image-batch.js';
import { field, notice, numberInput, row, select, slider } from '../ui.js';

const RATIOS = [
  ['1', '1 : 1 square', '1x1'],
  ['0.8', '4 : 5 portrait', '4x5'],
  ['0.75', '3 : 4 portrait', '3x4'],
  ['0.6667', '2 : 3 portrait', '2x3'],
  ['1.7778', '16 : 9 landscape', '16x9'],
  ['0.5625', '9 : 16 vertical', '9x16'],
  ['1.3333', '4 : 3 landscape', '4x3'],
  ['1.5', '3 : 2 landscape', '3x2'],
];

const ANCHORS = [
  ['center', 'Centre'],
  ['top', 'Top'],
  ['bottom', 'Bottom'],
  ['left', 'Left'],
  ['right', 'Right'],
];

export default {
  mount(root, ctx) {
    const settings = { ratio: '1', anchor: 'center', maxWidth: null, quality: 90 };

    imageBatch(root, ctx, {
      label: 'Drop images here to crop them',
      hint: 'Each picture is cropped to the largest area of the chosen shape. Nothing is stretched or padded.',
      zipName: 'cropped-images.zip',
      options: (process) => {
        const ratio = select(RATIOS.map(([value, label]) => [value, label]), settings.ratio, (value) => {
          settings.ratio = value;
          process();
        });
        const anchor = select(ANCHORS, settings.anchor, (value) => {
          settings.anchor = value;
          process();
        });
        const maxWidth = numberInput('', {
          min: 16,
          step: 1,
          placeholder: 'Keep the crop size',
          onInput: () => {
            settings.maxWidth = Number(maxWidth.value) || null;
            process();
          },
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
          row(field('Shape', ratio), field('Anchor', anchor), field('Max width (px)', maxWidth)),
          quality,
          notice('The anchor decides which side is kept: Centre trims both sides evenly, Top keeps the upper part. A picture already narrower than the shape is cropped further, never padded.', 'info'));
      },
      encode: async (image, file) => {
        const tag = RATIOS.find(([value]) => value === settings.ratio)?.[2] ?? 'crop';
        const box = cropRect(image.width, image.height, Number(settings.ratio), settings.anchor);
        const scale = settings.maxWidth ? Math.min(1, settings.maxWidth / box.w) : 1;
        const width = Math.max(1, Math.round(box.w * scale));
        const height = Math.max(1, Math.round(box.h * scale));
        const canvas = makeCanvas(width, height);
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image.source, box.x, box.y, box.w, box.h, 0, 0, width, height);
        const format = sourceFormat(file) ?? 'png';
        const blob = await encodeCanvas(canvas, { format, quality: settings.quality / 100 });
        return { blob, name: `${fileStem(file.name)}-${tag}.${FORMATS[format].ext}` };
      },
    });
  },
};
