import { el } from '../lib/dom.js';
import { imageLab } from '../lib/image-lab.js';
import { parseColor } from '../lib/color.js';
import { colorInput, field, select, slider } from '../ui.js';

function applyPixelEffect(imageData, effect, state) {
  const { data, width, height } = imageData;
  const src = new Uint8ClampedArray(data);
  const str = state.strength;

  if (effect === 'duotone') {
    const dark = parseColor(state.darkColor) || { r: 20, g: 24, b: 82 };
    const light = parseColor(state.lightColor) || { r: 248, g: 204, b: 120 };
    for (let i = 0; i < data.length; i += 4) {
      const l = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;
      data[i] = Math.round(dark.r + (light.r - dark.r) * l);
      data[i + 1] = Math.round(dark.g + (light.g - dark.g) * l);
      data[i + 2] = Math.round(dark.b + (light.b - dark.b) * l);
    }
    return;
  }

  if (effect === 'posterize') {
    const levels = Math.max(2, Math.round(2 + (str / 100) * 10));
    const step = 255 / (levels - 1);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.round(src[i] / step) * step;
      data[i + 1] = Math.round(src[i + 1] / step) * step;
      data[i + 2] = Math.round(src[i + 2] / step) * step;
    }
    return;
  }

  if (effect === 'solarize') {
    const thresh = Math.round((str / 100) * 255);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = src[i] > thresh ? 255 - src[i] : src[i];
      data[i + 1] = src[i + 1] > thresh ? 255 - src[i + 1] : src[i + 1];
      data[i + 2] = src[i + 2] > thresh ? 255 - src[i + 2] : src[i + 2];
    }
    return;
  }

  if (effect === 'colorize') {
    const tint = parseColor(state.darkColor) || { r: 37, g: 99, b: 235 };
    const k = str / 100;
    for (let i = 0; i < data.length; i += 4) {
      const l = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;
      data[i] = Math.round(src[i] * (1 - k) + tint.r * l * k);
      data[i + 1] = Math.round(src[i + 1] * (1 - k) + tint.g * l * k);
      data[i + 2] = Math.round(src[i + 2] * (1 - k) + tint.b * l * k);
    }
    return;
  }

  if (effect === 'grain') {
    const amp = (str / 100) * 70;
    let seed = 1337;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 - 0.5; };
    for (let i = 0; i < data.length; i += 4) {
      const n = rand() * amp;
      data[i] = Math.max(0, Math.min(255, src[i] + n));
      data[i + 1] = Math.max(0, Math.min(255, src[i + 1] + n));
      data[i + 2] = Math.max(0, Math.min(255, src[i + 2] + n));
    }
    return;
  }

  if (effect === 'vignette') {
    const cx = width / 2;
    const cy = height / 2;
    const maxD = Math.hypot(cx, cy);
    const power = 0.3 + (str / 100) * 0.9;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const d = Math.hypot(x - cx, y - cy) / maxD;
        const f = Math.max(0.08, 1 - (d * d) * power);
        const i = (y * width + x) * 4;
        data[i] = src[i] * f;
        data[i + 1] = src[i + 1] * f;
        data[i + 2] = src[i + 2] * f;
      }
    }
    return;
  }

  // Sobel edge / sketch / emboss 3x3 kernels
  const lumaAt = (x, y) => {
    const cx = Math.max(0, Math.min(width - 1, x));
    const cy = Math.max(0, Math.min(height - 1, y));
    const p = (cy * width + cx) * 4;
    return 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
  };

  if (effect === 'emboss') {
    const mix = 0.5 + (str / 100) * 1.5;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const tl = (Math.max(0, y - 1) * width + Math.max(0, x - 1)) * 4;
        const br = (Math.min(height - 1, y + 1) * width + Math.min(width - 1, x + 1)) * 4;
        const i = (y * width + x) * 4;
        for (let c = 0; c < 3; c += 1) {
          data[i + c] = Math.max(0, Math.min(255, 128 + (src[br + c] - src[tl + c]) * mix));
        }
      }
    }
    return;
  }

  if (effect === 'sobel' || effect === 'sketch') {
    const gain = 0.5 + (str / 100) * 1.8;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const tl = lumaAt(x - 1, y - 1), t = lumaAt(x, y - 1), tr = lumaAt(x + 1, y - 1);
        const l = lumaAt(x - 1, y), r = lumaAt(x + 1, y);
        const bl = lumaAt(x - 1, y + 1), b = lumaAt(x, y + 1), br = lumaAt(x + 1, y + 1);
        const gx = -tl - 2 * l - bl + tr + 2 * r + br;
        const gy = -tl - 2 * t - tr + bl + 2 * b + br;
        const mag = Math.min(255, Math.hypot(gx, gy) * gain);
        const val = effect === 'sketch' ? 255 - mag : mag;
        const i = (y * width + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = val;
      }
    }
  }
}

export default {
  mount(root, ctx) {
    imageLab(root, ctx, {
      label: 'Drop an image to apply creative effects',
      filename: (f, ext) => `${f.name.replace(/\.[^.]+$/, '')}-effect.${ext}`,
      controls(state, update) {
        state.effect = 'duotone';
        state.strength = 60;
        state.darkColor = '#1e1b4b';
        state.lightColor = '#fde047';

        const effectSel = select([
          ['duotone', 'Duotone shadow & highlight'],
          ['sobel', 'Sobel edge detection'],
          ['sketch', 'Pencil sketch'],
          ['emboss', 'Emboss relief'],
          ['posterize', 'Posterize color bands'],
          ['halftone', 'Halftone dot grid'],
          ['pixelart', 'Pixel art mosaic'],
          ['vignette', 'Lens vignette'],
          ['grain', 'Analog film grain'],
          ['colorize', 'Monochrome tint'],
          ['solarize', 'Solarize tones'],
        ], state.effect, (v) => {
          state.effect = v;
          colorRow.hidden = !['duotone', 'colorize'].includes(v);
          lightWrap.hidden = v !== 'duotone';
          update();
        });

        const strengthSlider = slider({ label: 'Intensity / Detail', min: 5, max: 100, value: state.strength, format: (v) => `${v}%`, onInput: (v) => { state.strength = v; update(); } });
        const darkPick = colorInput(state.darkColor, ({ text, valid }) => { if (valid) { state.darkColor = text; update(); } });
        const lightPick = colorInput(state.lightColor, ({ text, valid }) => { if (valid) { state.lightColor = text; update(); } });
        const lightWrap = field('Highlight color', lightPick.el);
        const colorRow = el('div', { class: 'grid-2' }, field('Primary / Shadow color', darkPick.el), lightWrap);

        return [field('Effect', effectSel), strengthSlider, colorRow];
      },
      draw(canvas, context, image, state) {
        const w = canvas.width;
        const h = canvas.height;
        if (state.effect === 'pixelart') {
          const step = Math.max(4, Math.round(4 + (state.strength / 100) * 32));
          const sw = Math.max(1, Math.round(w / step));
          const sh = Math.max(1, Math.round(h / step));
          const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
          tmp.getContext('2d').drawImage(image.source ?? image, 0, 0, sw, sh);
          context.imageSmoothingEnabled = false;
          context.drawImage(tmp, 0, 0, w, h);
          context.imageSmoothingEnabled = true;
          return;
        }
        context.drawImage(image.source ?? image, 0, 0, w, h);
        const imgData = context.getImageData(0, 0, w, h);
        if (state.effect === 'halftone') {
          const cell = Math.max(6, Math.round(6 + (100 - state.strength) * 0.14));
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, w, h);
          context.fillStyle = '#111111';
          const d = imgData.data;
          for (let y = 0; y < h; y += cell) {
            for (let x = 0; x < w; x += cell) {
              const sx = Math.min(w - 1, x + Math.floor(cell / 2));
              const sy = Math.min(h - 1, y + Math.floor(cell / 2));
              const p = (sy * w + sx) * 4;
              const l = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255;
              const r = (cell * 0.52) * (1 - l);
              if (r > 0.4) {
                context.beginPath();
                context.arc(x + cell / 2, y + cell / 2, r, 0, Math.PI * 2);
                context.fill();
              }
            }
          }
          return;
        }
        applyPixelEffect(imgData, state.effect, state);
        context.putImageData(imgData, 0, 0);
      },
    });
  },
};
