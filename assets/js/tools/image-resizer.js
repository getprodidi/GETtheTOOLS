import { el } from '../lib/dom.js';
import { FORMATS, encodeCanvas, makeCanvas, sourceFormat, supportsWebp } from '../lib/imaging.js';
import { fileStem } from '../lib/format.js';
import { imageBatch } from '../lib/image-batch.js';
import { checkbox, field, numberInput, segmented, select, slider } from '../ui.js';

function targetSize(origW, origH, settings) {
  if (settings.mode === 'percent') {
    const scale = Math.max(0.01, settings.percent / 100);
    return {
      width: Math.max(1, Math.round(origW * scale)),
      height: Math.max(1, Math.round(origH * scale)),
    };
  }

  let reqW = settings.width;
  let reqH = settings.height;
  if (!reqW && !reqH) return { width: origW, height: origH };

  if (settings.keepAspect) {
    let ratio;
    if (reqW && reqH) ratio = Math.min(reqW / origW, reqH / origH);
    else if (reqW) ratio = reqW / origW;
    else ratio = reqH / origH;
    if (settings.noUpscale) ratio = Math.min(1, ratio);
    return {
      width: Math.max(1, Math.round(origW * ratio)),
      height: Math.max(1, Math.round(origH * ratio)),
    };
  }

  let w = reqW || origW;
  let h = reqH || origH;
  if (settings.noUpscale) {
    w = Math.min(w, origW);
    h = Math.min(h, origH);
  }
  return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) };
}

export default {
  mount(root, ctx) {
    const settings = {
      mode: 'pixels',
      width: 1200,
      height: null,
      keepAspect: true,
      noUpscale: false,
      percent: 50,
      format: 'keep',
      quality: 85,
    };

    imageBatch(root, ctx, {
      label: 'Drop images here to resize',
      hint: 'Enter a width, a height, or both, or scale by percentage.',
      zipName: 'resized-images.zip',
      options: (process) => {
        const widthIn = numberInput(settings.width, {
          min: 1, max: 16000, step: 1, placeholder: 'Auto',
          onInput: () => {
            const v = Number(widthIn.value);
            settings.width = widthIn.value.trim() && Number.isFinite(v) && v >= 1 ? Math.round(v) : null;
            process();
          },
        });
        const heightIn = numberInput('', {
          min: 1, max: 16000, step: 1, placeholder: 'Auto',
          onInput: () => {
            const v = Number(heightIn.value);
            settings.height = heightIn.value.trim() && Number.isFinite(v) && v >= 1 ? Math.round(v) : null;
            process();
          },
        });
        const aspectBox = checkbox('Keep aspect ratio', settings.keepAspect, (on) => { settings.keepAspect = on; process(); });
        const noUpscaleBox = checkbox('Do not enlarge smaller images', settings.noUpscale, (on) => { settings.noUpscale = on; process(); });
        const pixelBox = el('div', { class: 'stack' },
          el('div', { class: 'grid-2' }, field('Width (px)', widthIn), field('Height (px)', heightIn)),
          el('div', { class: 'checks' }, aspectBox, noUpscaleBox));

        const percentSlider = slider({
          label: 'Scale', min: 10, max: 200, step: 5, value: settings.percent,
          format: (v) => `${v}%`,
          onInput: (v) => { settings.percent = v; process(); },
        });

        const formats = [['keep', 'Keep original format'], ['png', 'PNG'], ['jpeg', 'JPEG']];
        if (supportsWebp()) formats.push(['webp', 'WebP']);
        const formatSel = select(formats, settings.format, (v) => {
          settings.format = v;
          qualitySlider.hidden = v === 'png';
          process();
        });
        const qualitySlider = slider({
          label: 'Quality (JPEG / WebP)', min: 10, max: 100, step: 1, value: settings.quality,
          format: (v) => `${v}%`,
          onInput: (v) => { settings.quality = v; process(); },
        });

        const sync = () => {
          pixelBox.hidden = settings.mode !== 'pixels';
          percentSlider.hidden = settings.mode !== 'percent';
        };
        sync();

        return el('div', { class: 'stack' },
          segmented('resize-mode', [['pixels', 'By pixels'], ['percent', 'By percentage']], settings.mode, (v) => {
            settings.mode = v;
            sync();
            process();
          }, { label: 'Resize method' }),
          pixelBox,
          percentSlider,
          el('div', { class: 'grid-2' }, field('Output format', formatSel), qualitySlider));
      },
      encode: async (image, file) => {
        const size = targetSize(image.width, image.height, settings);
        const canvas = makeCanvas(size.width, size.height);
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image.source, 0, 0, size.width, size.height);
        const fmt = settings.format === 'keep' ? (sourceFormat(file) ?? 'png') : settings.format;
        const blob = await encodeCanvas(canvas, { format: fmt, quality: settings.quality / 100 });
        return { blob, name: `${fileStem(file.name)}-${size.width}x${size.height}.${FORMATS[fmt].ext}` };
      },
    });
  },
};
