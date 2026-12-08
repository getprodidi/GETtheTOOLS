// Parameterized family of specialized image tools: device/browser mockups, single-effect presets,
// rounded corners, white-bg removal, flip, pair converters, batch processor, and vertical/horizontal stitchers.
import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { FORMATS, canvasToBlob, encodeCanvas, loadImage, supportsWebp } from '../lib/imaging.js';
import { createZip } from '../lib/zip.js';
import { button, checkbox, colorInput, download, field, fileDrop, numberInput, select, slider, stack, textInput } from '../ui.js';

function applyEffectPixels(canvas, effect, strength) {
  const c = canvas.getContext('2d');
  const w = canvas.width; const h = canvas.height;
  if (effect === 'pixelart') {
    const step = Math.max(4, Math.round(4 + (strength / 100) * 28));
    const sw = Math.max(1, Math.round(w / step)); const sh = Math.max(1, Math.round(h / step));
    const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
    tmp.getContext('2d').drawImage(canvas, 0, 0, sw, sh);
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, w, h);
    c.drawImage(tmp, 0, 0, w, h);
    c.imageSmoothingEnabled = true;
    return;
  }
  const img = c.getImageData(0, 0, w, h);
  const d = img.data;
  const k = strength / 100;
  if (effect === 'grayscale') {
    for (let i = 0; i < d.length; i += 4) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = d[i + 1] = d[i + 2] = d[i] * (1 - k) + y * k; }
  } else if (effect === 'sepia') {
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i]; const g = d[i + 1]; const b = d[i + 2];
      d[i] = Math.min(255, r * (1 - k) + (r * 0.393 + g * 0.769 + b * 0.189) * k);
      d[i + 1] = Math.min(255, g * (1 - k) + (r * 0.349 + g * 0.686 + b * 0.168) * k);
      d[i + 2] = Math.min(255, b * (1 - k) + (r * 0.272 + g * 0.534 + b * 0.131) * k);
    }
  } else if (effect === 'invert') {
    for (let i = 0; i < d.length; i += 4) { d[i] = d[i] + (255 - 2 * d[i]) * k; d[i + 1] = d[i + 1] + (255 - 2 * d[i + 1]) * k; d[i + 2] = d[i + 2] + (255 - 2 * d[i + 2]) * k; }
  } else if (effect === 'duotone') {
    for (let i = 0; i < d.length; i += 4) {
      const t = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      d[i] = Math.round(18 * (1 - t) + 250 * t); d[i + 1] = Math.round(24 * (1 - t) + 204 * t); d[i + 2] = Math.round(78 * (1 - t) + 21 * t);
    }
  } else if (effect === 'posterize') {
    const levels = Math.max(2, Math.round(2 + (1 - k) * 8));
    for (let i = 0; i < d.length; i += 4) {
      d[i] = Math.round((Math.round((d[i] / 255) * (levels - 1)) / (levels - 1)) * 255);
      d[i + 1] = Math.round((Math.round((d[i + 1] / 255) * (levels - 1)) / (levels - 1)) * 255);
      d[i + 2] = Math.round((Math.round((d[i + 2] / 255) * (levels - 1)) / (levels - 1)) * 255);
    }
  } else if (effect === 'gamma') {
    const gExp = Math.max(0.25, Math.min(3.5, 2 - k * 1.5));
    for (let i = 0; i < d.length; i += 4) {
      d[i] = Math.round(255 * ((d[i] / 255) ** gExp));
      d[i + 1] = Math.round(255 * ((d[i + 1] / 255) ** gExp));
      d[i + 2] = Math.round(255 * ((d[i + 2] / 255) ** gExp));
    }
  } else if (effect === 'solarize') {
    const thr = Math.round(60 + (1 - k) * 160);
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > thr) d[i] = 255 - d[i];
      if (d[i + 1] > thr) d[i + 1] = 255 - d[i + 1];
      if (d[i + 2] > thr) d[i + 2] = 255 - d[i + 2];
    }
  } else if (effect === 'vignette') {
    const cx = w / 2; const cy = h / 2; const maxD = Math.hypot(cx, cy);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const ratio = Math.hypot(x - cx, y - cy) / maxD;
        const dim = 1 - Math.max(0, ratio - 0.35) * k * 1.35;
        const idx = (y * w + x) * 4;
        d[idx] = Math.max(0, d[idx] * dim); d[idx + 1] = Math.max(0, d[idx + 1] * dim); d[idx + 2] = Math.max(0, d[idx + 2] * dim);
      }
    }
  } else if (effect === 'grain') {
    const amp = k * 70;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * amp;
      d[i] = Math.max(0, Math.min(255, d[i] + n)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n)); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
  } else if (effect === 'colorize') {
    for (let i = 0; i < d.length; i += 4) {
      const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      d[i] = Math.min(255, d[i] * (1 - k) + (y * 0.25) * k);
      d[i + 1] = Math.min(255, d[i + 1] * (1 - k) + (y * 0.65) * k);
      d[i + 2] = Math.min(255, d[i + 2] * (1 - k) + (y * 1.15) * k);
    }
  } else if (effect === 'hue') {
    const ang = k * Math.PI * 2; const cosA = Math.cos(ang); const sinA = Math.sin(ang);
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i]; const g = d[i + 1]; const b = d[i + 2];
      d[i] = Math.max(0, Math.min(255, r * (0.213 + cosA * 0.787 - sinA * 0.213) + g * (0.715 - cosA * 0.715 - sinA * 0.715) + b * (0.072 - cosA * 0.072 + sinA * 0.928)));
      d[i + 1] = Math.max(0, Math.min(255, r * (0.213 - cosA * 0.213 + sinA * 0.143) + g * (0.715 + cosA * 0.285 + sinA * 0.140) + b * (0.072 - cosA * 0.072 - sinA * 0.283)));
      d[i + 2] = Math.max(0, Math.min(255, r * (0.213 - cosA * 0.213 - sinA * 0.787) + g * (0.715 - cosA * 0.715 + sinA * 0.715) + b * (0.072 + cosA * 0.928 + sinA * 0.072)));
    }
  } else if (effect === 'halftone') {
    const copy = new Uint8ClampedArray(d);
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#111111';
    const cell = Math.max(5, Math.round(5 + (1 - k) * 10));
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const idx = (Math.min(h - 1, y + Math.floor(cell / 2)) * w + Math.min(w - 1, x + Math.floor(cell / 2))) * 4;
        const dark = 1 - (0.299 * copy[idx] + 0.587 * copy[idx + 1] + 0.114 * copy[idx + 2]) / 255;
        c.beginPath(); c.arc(x + cell / 2, y + cell / 2, (dark * cell) / 2, 0, Math.PI * 2); c.fill();
      }
    }
    return;
  } else {
    // Kernel / luminance effects: edges, emboss, sketch, blur, sharpen.
    const src = new Uint8ClampedArray(d);
    const getLum = (x, y) => {
      const cx = Math.max(0, Math.min(w - 1, x)); const cy = Math.max(0, Math.min(h - 1, y));
      const idx = (cy * w + cx) * 4;
      return 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
    };
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = (y * w + x) * 4;
        if (effect === 'edges' || effect === 'sketch') {
          const gx = -getLum(x - 1, y - 1) - 2 * getLum(x - 1, y) - getLum(x - 1, y + 1) + getLum(x + 1, y - 1) + 2 * getLum(x + 1, y) + getLum(x + 1, y + 1);
          const gy = -getLum(x - 1, y - 1) - 2 * getLum(x, y - 1) - getLum(x + 1, y - 1) + getLum(x - 1, y + 1) + 2 * getLum(x, y + 1) + getLum(x + 1, y + 1);
          const mag = Math.min(255, Math.hypot(gx, gy) * (0.4 + k));
          const val = effect === 'sketch' ? 255 - mag : mag;
          d[idx] = d[idx + 1] = d[idx + 2] = val;
        } else if (effect === 'emboss') {
          const v = Math.max(0, Math.min(255, 128 + (getLum(x + 1, y + 1) - getLum(x - 1, y - 1)) * (0.6 + k * 2)));
          d[idx] = d[idx + 1] = d[idx + 2] = v;
        } else if (effect === 'blur' || effect === 'sharpen') {
          for (let ch = 0; ch < 3; ch += 1) {
            const cPx = src[idx + ch];
            const avg = (
              src[(Math.max(0, y - 1) * w + x) * 4 + ch]
              + src[(Math.min(h - 1, y + 1) * w + x) * 4 + ch]
              + src[(y * w + Math.max(0, x - 1)) * 4 + ch]
              + src[(y * w + Math.min(w - 1, x + 1)) * 4 + ch]
            ) / 4;
            d[idx + ch] = effect === 'blur'
              ? Math.round(cPx * (1 - k) + avg * k)
              : Math.max(0, Math.min(255, Math.round(cPx + (cPx - avg) * (k * 2.5))));
          }
        }
      }
    }
  }
  c.putImageData(img, 0, 0);
}

function makeEffectPreset({ effect = 'grayscale', defaultStrength = 85, label = 'Effect strength' } = {}) {
  return {
    mount(root, ctx) {
      let image = null; let stem = 'edited'; let strength = defaultStrength;
      const canvas = el('canvas', { class: 'preview-canvas' });
      const stage = el('div', { class: 'preview-stage', hidden: true }, canvas);
      const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open an image to preview this filter locally.');
      const sSlider = slider({ label, min: 0, max: 100, step: 1, value: strength, format: (v) => `${v}%`, onInput: (v) => { strength = v; paint(); } });
      const saveBtn = button('Download PNG', async () => image && download(await canvasToBlob(canvas, 'image/png', 1), `${stem}-${effect}.png`), { variant: 'primary', icon: 'download' });
      saveBtn.disabled = true;

      function paint() {
        if (!image) return;
        canvas.width = image.width; canvas.height = image.height;
        canvas.getContext('2d').drawImage(image.source ?? image, 0, 0);
        applyEffectPixels(canvas, effect, strength);
        stage.hidden = false; saveBtn.disabled = false;
        status.textContent = `Applied ${effect} filter (${canvas.width} x ${canvas.height} px).`;
        status.className = 'tool-status is-ok';
      }

      async function open(file) {
        if (!file) return;
        image?.close?.();
        image = await loadImage(file);
        stem = fileStem(file.name);
        paint();
      }

      root.append(stack(
        fileDrop({ accept: 'image/*', label: 'Drop an image file', onFiles: ([f]) => f && open(f) }).el,
        el('div', { class: 'options' }, sSlider, el('div', { class: 'toolbar' }, saveBtn)),
        status,
        stage,
      ));
      if (ctx.files?.[0]) open(ctx.files[0]);
    },
  };
}

function makeMockupTool({ mode = 'browser' } = {}) {
  return {
    mount(root, ctx) {
      let image = null; let stem = 'mockup';
      let urlLabel = 'https://getthetools.local';
      let darkFrame = true;
      let pad = 44;

      const canvas = el('canvas', { class: 'preview-canvas' });
      const stage = el('div', { class: 'preview-stage', hidden: true }, canvas);
      const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Drop any screenshot to render inside the device/window frame.');
      const titleIn = textInput(urlLabel, { 'aria-label': 'Window / address label', onInput: () => { urlLabel = titleIn.value; draw(); } });
      const darkCheck = checkbox('Dark device/window frame', darkFrame, (v) => { darkFrame = v; draw(); });
      const padSlider = slider({ label: 'Backdrop padding', min: 16, max: 96, step: 4, value: pad, format: (v) => `${v} px`, onInput: (v) => { pad = v; draw(); } });
      const saveBtn = button('Download PNG', async () => image && download(await canvasToBlob(canvas, 'image/png', 1), `${stem}-${mode}.png`), { variant: 'primary', icon: 'download' });
      saveBtn.disabled = true;

      function draw() {
        if (!image) return;
        const sw = image.width; const sh = image.height;
        const barH = mode === 'phone' || mode === 'laptop' ? 0 : 40;
        const bezel = mode === 'phone' ? 22 : mode === 'laptop' ? 26 : 0;
        const baseH = mode === 'laptop' ? 28 : 0;
        const cw = sw + (pad + bezel) * 2;
        const ch = sh + barH + (pad + bezel) * 2 + baseH;
        canvas.width = cw; canvas.height = ch;
        const c = canvas.getContext('2d');

        const grad = c.createLinearGradient(0, 0, cw, ch);
        grad.addColorStop(0, '#0f172a'); grad.addColorStop(1, '#312e81');
        c.fillStyle = grad; c.fillRect(0, 0, cw, ch);

        const fx = pad; const fy = pad;
        const fw = sw + bezel * 2; const fh = sh + barH + bezel * 2;
        c.save();
        c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 32; c.shadowOffsetY = 14;
        c.fillStyle = darkFrame ? '#18181b' : '#fafafa';
        c.beginPath(); c.roundRect(fx, fy, fw, fh, mode === 'phone' ? 32 : 14); c.fill();
        c.restore();

        if (barH > 0) {
          c.fillStyle = darkFrame ? '#27272a' : '#e4e4e7';
          c.beginPath(); c.roundRect(fx, fy, fw, barH, [14, 14, 0, 0]); c.fill();
          if (mode === 'macos' || mode === 'browser') {
            ['#ef4444', '#f59e0b', '#22c55e'].forEach((col, i) => {
              c.fillStyle = col; c.beginPath(); c.arc(fx + 20 + i * 18, fy + barH / 2, 5.5, 0, Math.PI * 2); c.fill();
            });
          }
          if (mode === 'browser') {
            c.fillStyle = darkFrame ? '#18181b' : '#ffffff';
            c.beginPath(); c.roundRect(fx + 86, fy + 8, Math.max(120, fw - 110), 24, 6); c.fill();
            c.fillStyle = darkFrame ? '#a1a1aa' : '#52525b';
            c.font = '12px sans-serif'; c.textBaseline = 'middle';
            c.fillText(urlLabel.slice(0, 60), fx + 98, fy + barH / 2);
          } else if (mode === 'windows') {
            c.fillStyle = darkFrame ? '#e4e4e7' : '#27272a';
            c.font = '13px sans-serif'; c.textBaseline = 'middle';
            c.fillText(urlLabel.slice(0, 50), fx + 14, fy + barH / 2);
            c.textAlign = 'right'; c.fillText('_   []   x', fx + fw - 14, fy + barH / 2); c.textAlign = 'left';
          }
        }
        c.drawImage(image.source ?? image, fx + bezel, fy + bezel + barH, sw, sh);
        if (mode === 'laptop') {
          c.fillStyle = darkFrame ? '#52525b' : '#d4d4d8';
          c.beginPath(); c.roundRect(Math.max(4, fx - 22), fy + fh + 2, fw + 44, 18, [2, 2, 10, 10]); c.fill();
        }
        stage.hidden = false; saveBtn.disabled = false;
        status.textContent = `Rendered ${mode} frame (${cw} x ${ch} px).`;
        status.className = 'tool-status is-ok';
      }

      async function open(file) {
        if (!file) return;
        image?.close?.();
        image = await loadImage(file);
        stem = fileStem(file.name);
        draw();
      }

      root.append(stack(
        fileDrop({ accept: 'image/*', label: 'Drop screenshot image', onFiles: ([f]) => f && open(f) }).el,
        el('div', { class: 'options' }, field('Label / URL', titleIn), padSlider, darkCheck, el('div', { class: 'toolbar' }, saveBtn)),
        status,
        stage,
      ));
      if (ctx.files?.[0]) open(ctx.files[0]);
    },
  };
}

function makeConvertPreset({ targetFormat = 'png', acceptStr = 'image/*', qualityDefault = 0.86, label = 'Convert image' } = {}) {
  return {
    mount(root, ctx) {
      let files = []; let q = qualityDefault;
      const qSlider = slider({ label: 'Output quality', min: 10, max: 100, step: 1, value: Math.round(q * 100), format: (v) => `${v}%`, onInput: (v) => { q = v / 100; } });
      if (targetFormat === 'png') qSlider.hidden = true;
      const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, `${label} locally for single files or batch ZIP.`);
      const listSlot = el('div', { class: 'stack' });
      const runBtn = button(`Convert & download ${targetFormat.toUpperCase()}`, runConvert, { variant: 'primary', icon: 'download' });
      runBtn.disabled = true;

      async function runConvert() {
        if (!files.length) return;
        const fmt = targetFormat === 'webp' && !supportsWebp() ? 'jpeg' : targetFormat;
        const ext = FORMATS[fmt]?.ext || fmt;
        const outEntries = [];
        for (const file of files) {
          const img = await loadImage(file);
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
          if (fmt === 'jpeg') { c.getContext('2d').fillStyle = '#ffffff'; c.getContext('2d').fillRect(0, 0, c.width, c.height); }
          c.getContext('2d').drawImage(img.source ?? img, 0, 0);
          img.close?.();
          const blob = await encodeCanvas(c, { format: fmt, quality: q });
          outEntries.push({ path: `${fileStem(file.name)}.${ext}`, blob });
        }
        if (outEntries.length === 1) {
          download(outEntries[0].blob, outEntries[0].path);
        } else {
          const zipBlob = await createZip(outEntries.map((o) => ({ path: o.path, data: o.blob })));
          download(zipBlob, `converted-${ext}-batch.zip`);
        }
        status.textContent = `Converted ${outEntries.length} file(s) to ${ext.toUpperCase()}.`;
        status.className = 'tool-status is-ok';
      }

      function onPick(picked) {
        files = [...picked];
        runBtn.disabled = !files.length;
        listSlot.replaceChildren(...files.slice(0, 8).map((f) => el('p', { class: 'muted' }, `${f.name} (${formatBytes(f.size)})`)));
        status.textContent = `${files.length} image(s) queued.`;
        status.className = 'tool-status is-ok';
      }

      root.append(stack(
        fileDrop({ accept: acceptStr, multiple: true, label, onFiles: onPick }).el,
        el('div', { class: 'options' }, qSlider, el('div', { class: 'toolbar' }, runBtn)),
        status,
        listSlot,
      ));
      if (ctx.files?.length) onPick(ctx.files);
    },
  };
}

export const grayscaleImage = makeEffectPreset({ effect: 'grayscale', defaultStrength: 100 });
export const sepiaFilter = makeEffectPreset({ effect: 'sepia', defaultStrength: 90 });
export const invertImage = makeEffectPreset({ effect: 'invert', defaultStrength: 100 });
export const duotoneGenerator = makeEffectPreset({ effect: 'duotone', defaultStrength: 100 });
export const posterizeImage = makeEffectPreset({ effect: 'posterize', defaultStrength: 75 });
export const embossImage = makeEffectPreset({ effect: 'emboss', defaultStrength: 70 });
export const edgeDetection = makeEffectPreset({ effect: 'edges', defaultStrength: 65 });
export const photoToSketch = makeEffectPreset({ effect: 'sketch', defaultStrength: 70 });
export const halftoneGenerator = makeEffectPreset({ effect: 'halftone', defaultStrength: 60 });
export const pixelArtMaker = makeEffectPreset({ effect: 'pixelart', defaultStrength: 45 });
export const colorizeImage = makeEffectPreset({ effect: 'colorize', defaultStrength: 80 });
export const vignetteEffect = makeEffectPreset({ effect: 'vignette', defaultStrength: 65 });
export const filmGrain = makeEffectPreset({ effect: 'grain', defaultStrength: 40 });
export const blurImage = makeEffectPreset({ effect: 'blur', defaultStrength: 85 });
export const sharpenImage = makeEffectPreset({ effect: 'sharpen', defaultStrength: 60 });
export const gammaCorrection = makeEffectPreset({ effect: 'gamma', defaultStrength: 70 });
export const hueShift = makeEffectPreset({ effect: 'hue', defaultStrength: 35 });
export const solarizeImage = makeEffectPreset({ effect: 'solarize', defaultStrength: 55 });
export const imageFilters = makeEffectPreset({ effect: 'sepia', defaultStrength: 75, label: 'Film look intensity' });

export const browserMockup = makeMockupTool({ mode: 'browser' });
export const macosWindowFrame = makeMockupTool({ mode: 'macos' });
export const windowsWindowFrame = makeMockupTool({ mode: 'windows' });
export const phoneMockup = makeMockupTool({ mode: 'phone' });
export const laptopMockup = makeMockupTool({ mode: 'laptop' });

export const jpgToPng = makeConvertPreset({ targetFormat: 'png', acceptStr: '.jpg,.jpeg,image/jpeg', label: 'Drop JPG/JPEG files to convert to PNG' });
export const pngToJpg = makeConvertPreset({ targetFormat: 'jpeg', acceptStr: '.png,image/png', label: 'Drop PNG files to convert to JPG' });
export const jpgToWebp = makeConvertPreset({ targetFormat: 'webp', acceptStr: '.jpg,.jpeg,image/jpeg', label: 'Drop JPG files to convert to WebP' });
export const pngToWebp = makeConvertPreset({ targetFormat: 'webp', acceptStr: '.png,image/png', label: 'Drop PNG files to convert to WebP' });
export const webpToJpg = makeConvertPreset({ targetFormat: 'jpeg', acceptStr: '.webp,image/webp', label: 'Drop WebP files to convert to JPG' });
export const webpToPng = makeConvertPreset({ targetFormat: 'png', acceptStr: '.webp,image/webp', label: 'Drop WebP files to convert to PNG' });
export const bmpToPng = makeConvertPreset({ targetFormat: 'png', acceptStr: '.bmp,image/bmp,image/x-ms-bmp', label: 'Drop BMP files to convert to PNG' });
export const gifToPng = makeConvertPreset({ targetFormat: 'png', acceptStr: '.gif,image/gif', label: 'Drop GIF files to convert first frame to PNG' });
export const imageOptimizer = makeConvertPreset({ targetFormat: 'webp', qualityDefault: 0.8, label: 'One-click WebP optimization' });

export const imageFlip = {
  mount(root, ctx) {
    let image = null; let stem = 'flipped'; let flipH = true; let flipV = false;
    const canvas = el('canvas', { class: 'preview-canvas' });
    const stage = el('div', { class: 'preview-stage', hidden: true }, canvas);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open an image to mirror horizontally or vertically.');
    const hCheck = checkbox('Mirror horizontally', flipH, (v) => { flipH = v; paint(); });
    const vCheck = checkbox('Mirror vertically', flipV, (v) => { flipV = v; paint(); });
    const saveBtn = button('Download PNG', async () => image && download(await canvasToBlob(canvas, 'image/png', 1), `${stem}-flipped.png`), { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    function paint() {
      if (!image) return;
      canvas.width = image.width; canvas.height = image.height;
      const c = canvas.getContext('2d');
      c.save();
      c.translate(flipH ? canvas.width : 0, flipV ? canvas.height : 0);
      c.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      c.drawImage(image.source ?? image, 0, 0);
      c.restore();
      stage.hidden = false; saveBtn.disabled = false;
      status.textContent = `Mirrored (${canvas.width} x ${canvas.height} px).`; status.className = 'tool-status is-ok';
    }
    async function open(file) { if (!file) return; image?.close?.(); image = await loadImage(file); stem = fileStem(file.name); paint(); }
    root.append(stack(fileDrop({ accept: 'image/*', label: 'Drop image to flip', onFiles: ([f]) => f && open(f) }).el, el('div', { class: 'options' }, hCheck, vCheck, el('div', { class: 'toolbar' }, saveBtn)), status, stage));
    if (ctx.files?.[0]) open(ctx.files[0]);
  },
};

export const roundedCorners = {
  mount(root, ctx) {
    let image = null; let stem = 'rounded'; let radiusPct = 14;
    const canvas = el('canvas', { class: 'preview-canvas preview-canvas--checker' });
    const stage = el('div', { class: 'preview-stage', hidden: true }, canvas);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open an image to round corners transparently.');
    const rSlider = slider({ label: 'Corner radius', min: 0, max: 50, step: 1, value: radiusPct, format: (v) => `${v}%`, onInput: (v) => { radiusPct = v; paint(); } });
    const saveBtn = button('Download rounded PNG', async () => image && download(await canvasToBlob(canvas, 'image/png', 1), `${stem}-rounded.png`), { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    function paint() {
      if (!image) return;
      const w = image.width; const h = image.height;
      canvas.width = w; canvas.height = h;
      const c = canvas.getContext('2d');
      const r = (Math.min(w, h) * radiusPct) / 100;
      c.clearRect(0, 0, w, h);
      c.save(); c.beginPath(); c.roundRect(0, 0, w, h, r); c.clip();
      c.drawImage(image.source ?? image, 0, 0, w, h);
      c.restore();
      stage.hidden = false; saveBtn.disabled = false;
      status.textContent = `Rounded corners (${w} x ${h} px, r=${Math.round(r)} px).`; status.className = 'tool-status is-ok';
    }
    async function open(file) { if (!file) return; image?.close?.(); image = await loadImage(file); stem = fileStem(file.name); paint(); }
    root.append(stack(fileDrop({ accept: 'image/*', label: 'Drop image to round corners', onFiles: ([f]) => f && open(f) }).el, el('div', { class: 'options' }, rSlider, el('div', { class: 'toolbar' }, saveBtn)), status, stage));
    if (ctx.files?.[0]) open(ctx.files[0]);
  },
};

export const removeWhiteBackground = {
  mount(root, ctx) {
    let image = null; let stem = 'nobg'; let thresh = 232;
    const canvas = el('canvas', { class: 'preview-canvas preview-canvas--checker' });
    const stage = el('div', { class: 'preview-stage', hidden: true }, canvas);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open an image on white background to convert white pixels to transparent.');
    const tSlider = slider({ label: 'White cutoff threshold', min: 150, max: 254, step: 1, value: thresh, onInput: (v) => { thresh = v; paint(); } });
    const saveBtn = button('Download transparent PNG', async () => image && download(await canvasToBlob(canvas, 'image/png', 1), `${stem}-transparent.png`), { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    function paint() {
      if (!image) return;
      canvas.width = image.width; canvas.height = image.height;
      const c = canvas.getContext('2d');
      c.drawImage(image.source ?? image, 0, 0);
      const data = c.getImageData(0, 0, canvas.width, canvas.height);
      const d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        const minC = Math.min(d[i], d[i + 1], d[i + 2]);
        if (minC >= thresh) d[i + 3] = 0;
        else if (minC > thresh - 25) d[i + 3] = Math.round(((thresh - minC) / 25) * d[i + 3]);
      }
      c.putImageData(data, 0, 0);
      stage.hidden = false; saveBtn.disabled = false;
      status.textContent = `Cleared near-white pixels (>=${thresh}).`; status.className = 'tool-status is-ok';
    }
    async function open(file) { if (!file) return; image?.close?.(); image = await loadImage(file); stem = fileStem(file.name); paint(); }
    root.append(stack(fileDrop({ accept: 'image/*', label: 'Drop image with white background', onFiles: ([f]) => f && open(f) }).el, el('div', { class: 'options' }, tSlider, el('div', { class: 'toolbar' }, saveBtn)), status, stage));
    if (ctx.files?.[0]) open(ctx.files[0]);
  },
};

function makeStitchTool(vertical) {
  return {
    mount(root, ctx) {
      let bitmaps = [];
      let gap = 12;
      const canvas = el('canvas', { class: 'preview-canvas' });
      const stage = el('div', { class: 'preview-stage', hidden: true }, canvas);
      const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Drop two or more images to stitch cleanly.');
      const gapIn = numberInput(gap, { min: 0, max: 120, step: 2, onInput: () => { gap = Math.max(0, Number(gapIn.value) || 0); draw(); } });
      const saveBtn = button('Download stitched PNG', async () => bitmaps.length && download(await canvasToBlob(canvas, 'image/png', 1), vertical ? 'stitched-vertical.png' : 'stitched-horizontal.png'), { variant: 'primary', icon: 'download' });
      saveBtn.disabled = true;

      function draw() {
        if (!bitmaps.length) return;
        const maxW = Math.max(...bitmaps.map((b) => b.width));
        const maxH = Math.max(...bitmaps.map((b) => b.height));
        canvas.width = vertical ? maxW : bitmaps.reduce((s, b) => s + b.width, 0) + gap * (bitmaps.length - 1);
        canvas.height = vertical ? bitmaps.reduce((s, b) => s + b.height, 0) + gap * (bitmaps.length - 1) : maxH;
        const c = canvas.getContext('2d');
        c.fillStyle = '#ffffff'; c.fillRect(0, 0, canvas.width, canvas.height);
        let cur = 0;
        for (const b of bitmaps) {
          c.drawImage(b.source ?? b, vertical ? Math.round((maxW - b.width) / 2) : cur, vertical ? cur : Math.round((maxH - b.height) / 2));
          cur += (vertical ? b.height : b.width) + gap;
        }
        stage.hidden = false; saveBtn.disabled = false;
        status.textContent = `Stitched ${bitmaps.length} images -> ${canvas.width} x ${canvas.height} px.`; status.className = 'tool-status is-ok';
      }
      async function onFiles(picked) {
        bitmaps.forEach((b) => b.close?.());
        bitmaps = [];
        for (const f of picked) bitmaps.push(await loadImage(f));
        draw();
      }
      root.append(stack(fileDrop({ accept: 'image/*', multiple: true, label: vertical ? 'Drop screenshots to stack vertically' : 'Drop images to place side by side', onFiles }).el, el('div', { class: 'options' }, field('Gap (px)', gapIn), el('div', { class: 'toolbar' }, saveBtn)), status, stage));
      if (ctx.files?.length) onFiles(ctx.files);
    },
  };
}

export const screenshotStitchVertical = makeStitchTool(true);
export const screenshotStitchHorizontal = makeStitchTool(false);
export const imageTransform = makeConvertPreset({ targetFormat: 'png', label: 'Batch transform & export images as PNG/ZIP' });
export const batchImages = makeConvertPreset({ targetFormat: 'webp', qualityDefault: 0.85, label: 'Batch resize/compress & export WebP ZIP' });
