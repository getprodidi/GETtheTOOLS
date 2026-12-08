import { el } from '../lib/dom.js';
import { FORMATS, encodeCanvas, makeCanvas, sourceFormat } from '../lib/imaging.js';
import { fileStem } from '../lib/format.js';
import { imageBatch } from '../lib/image-batch.js';
import { checkbox, field, notice, numberInput, row, select, slider } from '../ui.js';

const MODES = [
  ['fit', 'Fit inside a box'],
  ['stretch', 'Stretch to an exact size'],
  ['percent', 'Scale by a percentage'],
];

export default {
  mount(root, ctx) {
    const settings = { mode: 'fit', width: 1600, height: 1600, percent: 50, enlarge: false, quality: 90 };

    imageBatch(root, ctx, {
      label: 'Drop images here to resize them',
      hint: 'Set a box, an exact size or a percentage. The new pixel size is written into each file name.',
      zipName: 'resized-images.zip',
      options: (process) => {
        const mode = select(MODES, settings.mode, (value) => {
          settings.mode = value;
          sync();
          process();
        });
        const width = numberInput(settings.width, {
          min: 1,
          step: 1,
          onInput: () => {
            settings.width = Number(width.value) || null;
            process();
          },
        });
        const height = numberInput(settings.height, {
          min: 1,
          step: 1,
          onInput: () => {
            settings.height = Number(height.value) || null;
            process();
          },
        });
        const percent = numberInput(settings.percent, {
          min: 1,
          max: 400,
          step: 1,
          onInput: () => {
            settings.percent = Number(percent.value) || 1;
            process();
          },
        });
        const boxFields = row(field('Width (px)', width), field('Height (px)', height));
        const percentField = field('Percentage', percent, 'A value above 100 makes the picture larger.');
        const enlarge = checkbox('Allow enlarging pictures that are smaller than the box', settings.enlarge, (on) => {
          settings.enlarge = on;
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
        const sync = () => {
          const byPercent = settings.mode === 'percent';
          boxFields.hidden = byPercent;
          percentField.hidden = !byPercent;
          enlarge.hidden = byPercent;
        };
        sync();
        return el('div', { class: 'stack' },
          field('How to resize', mode),
          boxFields,
          percentField,
          enlarge,
          quality,
          notice('Fit inside keeps the proportions and never crops. Stretch changes the proportions to hit both numbers exactly. Canvas resampling is chosen by the browser, so fine details can differ slightly between browsers.', 'info'));
      },
      encode: async (image, file) => {
        let width = image.width;
        let height = image.height;
        if (settings.mode === 'percent') {
          const factor = Math.max(1, settings.percent) / 100;
          width = Math.max(1, Math.round(image.width * factor));
          height = Math.max(1, Math.round(image.height * factor));
        } else if (settings.mode === 'stretch') {
          width = Math.max(1, Math.round(settings.width || image.width));
          height = Math.max(1, Math.round(settings.height || image.height));
        } else {
          const capWidth = settings.width || Infinity;
          const capHeight = settings.height || Infinity;
          let scale = Math.min(capWidth / image.width, capHeight / image.height);
          if (!Number.isFinite(scale)) scale = 1;
          if (!settings.enlarge) scale = Math.min(scale, 1);
          width = Math.max(1, Math.round(image.width * scale));
          height = Math.max(1, Math.round(image.height * scale));
        }
        const canvas = makeCanvas(width, height);
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image.source, 0, 0, width, height);
        const format = sourceFormat(file) ?? 'png';
        const blob = await encodeCanvas(canvas, { format, quality: settings.quality / 100 });
        return { blob, name: `${fileStem(file.name)}-${width}x${height}.${FORMATS[format].ext}` };
      },
    });
  },
};
