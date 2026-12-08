// Pure image processing, filter presets, aspect math, and annotation geometry for Screenshot Studio and Photo Editor.
import { clamp } from './format.js';

export const DEFAULT_ADJUSTMENTS = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  saturation: 0,
  vibrance: 0,
  temperature: 0,
  tint: 0,
  sharpness: 0,
  blur: 0,
  vignette: 0,
  grain: 0,
};

export const PHOTO_FILTERS = [
  { id: 'original', name: 'Original', params: {} },
  { id: 'cinematic', name: 'Cinematic', params: { contrast: 16, saturation: -12, temperature: -10, shadows: -12, vignette: 24, splitShadow: [10, 26, 44], splitHighlight: [40, 28, 10], splitMix: 0.22 } },
  { id: 'warm', name: 'Warm', params: { temperature: 32, saturation: 10, brightness: 4, highlights: -6 } },
  { id: 'cool', name: 'Cool', params: { temperature: -32, tint: 8, contrast: 8, saturation: -8 } },
  { id: 'vintage', name: 'Vintage', params: { saturation: -26, contrast: -8, temperature: 20, fade: 22, sepia: 0.28, grain: 14, vignette: 18 } },
  { id: 'noir', name: 'Noir', params: { mono: 1, contrast: 32, shadows: -18, highlights: 12, vignette: 35, grain: 18 } },
  { id: 'fade', name: 'Fade', params: { fade: 34, contrast: -14, saturation: -18, brightness: 6 } },
  { id: 'dramatic', name: 'Dramatic', params: { contrast: 34, shadows: -20, saturation: -15, sharpness: 24, vignette: 28 } },
  { id: 'mono', name: 'Mono', params: { mono: 1, contrast: 10 } },
  { id: 'sepia', name: 'Sepia', params: { sepia: 0.85, contrast: 6, temperature: 12 } },
  { id: 'film', name: 'Film', params: { contrast: 12, vibrance: 16, fade: 14, temperature: 8, grain: 20 } },
  { id: 'matte', name: 'Matte', params: { fade: 28, contrast: -10, highlights: -14, saturation: -10 } },
];

export const ASPECT_RATIOS = [
  { id: 'auto', label: 'Auto', ratio: null },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
];

export const GRADIENT_PRESETS = [
  { id: 'dusk', label: 'Dusk', start: '#7c3aed', end: '#06b6d4', angle: 135 },
  { id: 'ocean', label: 'Ocean', start: '#0f172a', end: '#0284c7', angle: 135 },
  { id: 'ember', label: 'Ember', start: '#9a3412', end: '#f59e0b', angle: 135 },
  { id: 'mint', label: 'Mint', start: '#065f46', end: '#34d399', angle: 135 },
  { id: 'slate', label: 'Slate', start: '#18181b', end: '#52525b', angle: 135 },
  { id: 'aurora', label: 'Aurora', start: '#4f46e5', end: '#ec4899', angle: 135 },
];

export const SOLID_PRESETS = ['#0d0e10', '#f5f5f7', '#1e293b', '#fef3c7', '#e0e7ff', '#fce7f3'];

export function isDefaultAdjustments(adj = DEFAULT_ADJUSTMENTS) {
  return Object.keys(DEFAULT_ADJUSTMENTS).every((k) => (adj[k] ?? 0) === 0);
}

/** Computes canvas dimensions that enclose content (w x h) while matching the chosen aspect ratio. */
export function fitCanvasAspect(contentW, contentH, aspectId) {
  const spec = ASPECT_RATIOS.find((item) => item.id === aspectId);
  if (!spec || !spec.ratio) return { width: Math.max(1, Math.round(contentW)), height: Math.max(1, Math.round(contentH)) };
  const target = spec.ratio;
  const current = contentW / Math.max(1, contentH);
  if (current > target) {
    return { width: Math.round(contentW), height: Math.max(1, Math.round(contentW / target)) };
  }
  return { width: Math.max(1, Math.round(contentH * target)), height: Math.round(contentH) };
}

/** Separable fast box blur on an RGBA buffer. */
function boxBlurRgba(src, width, height, radius) {
  const r = Math.max(1, Math.min(24, Math.round(radius)));
  const temp = new Uint8ClampedArray(src.length);
  const dst = new Uint8ClampedArray(src.length);
  const div = r * 2 + 1;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (let k = -r; k <= r; k += 1) {
        const cx = clamp(x + k, 0, width - 1);
        const idx = rowOffset + cx * 4;
        sr += src[idx];
        sg += src[idx + 1];
        sb += src[idx + 2];
        sa += src[idx + 3];
      }
      const outIdx = rowOffset + x * 4;
      temp[outIdx] = sr / div;
      temp[outIdx + 1] = sg / div;
      temp[outIdx + 2] = sb / div;
      temp[outIdx + 3] = sa / div;
    }
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (let k = -r; k <= r; k += 1) {
        const cy = clamp(y + k, 0, height - 1);
        const idx = (cy * width + x) * 4;
        sr += temp[idx];
        sg += temp[idx + 1];
        sb += temp[idx + 2];
        sa += temp[idx + 3];
      }
      const outIdx = (y * width + x) * 4;
      dst[outIdx] = sr / div;
      dst[outIdx + 1] = sg / div;
      dst[outIdx + 2] = sb / div;
      dst[outIdx + 3] = sa / div;
    }
  }
  return dst;
}

/** Deterministic integer hash in [-1, 1] for flicker-free film grain. */
function pixelNoise(x, y) {
  let n = ((x * 374761393) + (y * 668265263)) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return ((n & 0xffff) / 32767.5) - 1;
}

/**
 * Applies non-destructive tone, color, detail, vignette, grain, and a named filter preset
 * to an RGBA pixel buffer in place. Returns the modified buffer.
 */
export function processPhotoPixels(rgba, width, height, adjustments = DEFAULT_ADJUSTMENTS, filterId = 'original', filterIntensity = 100) {
  const filterSpec = PHOTO_FILTERS.find((f) => f.id === filterId)?.params || {};
  const mix = filterId === 'original' ? 0 : clamp(filterIntensity, 0, 100) / 100;

  const adj = {
    exposure: clamp((adjustments.exposure || 0) + (filterSpec.exposure || 0) * mix, -100, 100),
    brightness: clamp((adjustments.brightness || 0) + (filterSpec.brightness || 0) * mix, -100, 100),
    contrast: clamp((adjustments.contrast || 0) + (filterSpec.contrast || 0) * mix, -100, 100),
    highlights: clamp((adjustments.highlights || 0) + (filterSpec.highlights || 0) * mix, -100, 100),
    shadows: clamp((adjustments.shadows || 0) + (filterSpec.shadows || 0) * mix, -100, 100),
    saturation: clamp((adjustments.saturation || 0) + (filterSpec.saturation || 0) * mix, -100, 100),
    vibrance: clamp((adjustments.vibrance || 0) + (filterSpec.vibrance || 0) * mix, -100, 100),
    temperature: clamp((adjustments.temperature || 0) + (filterSpec.temperature || 0) * mix, -100, 100),
    tint: clamp((adjustments.tint || 0) + (filterSpec.tint || 0) * mix, -100, 100),
    sharpness: clamp((adjustments.sharpness || 0) + (filterSpec.sharpness || 0) * mix, 0, 100),
    blur: clamp(adjustments.blur || 0, 0, 100),
    vignette: clamp((adjustments.vignette || 0) + (filterSpec.vignette || 0) * mix, -100, 100),
    grain: clamp((adjustments.grain || 0) + (filterSpec.grain || 0) * mix, 0, 100),
  };

  if (adj.blur > 0) {
    const blurred = boxBlurRgba(rgba, width, height, 1 + (adj.blur / 100) * 10);
    rgba.set(blurred);
  }

  if (adj.sharpness > 0) {
    const softened = boxBlurRgba(rgba, width, height, 1);
    const amount = (adj.sharpness / 100) * 1.4;
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = clamp(rgba[i] + (rgba[i] - softened[i]) * amount, 0, 255);
      rgba[i + 1] = clamp(rgba[i + 1] + (rgba[i + 1] - softened[i + 1]) * amount, 0, 255);
      rgba[i + 2] = clamp(rgba[i + 2] + (rgba[i + 2] - softened[i + 2]) * amount, 0, 255);
    }
  }

  const expScale = Math.pow(2, adj.exposure / 65);
  const brightShift = adj.brightness * 1.1;
  const contrastFactor = (100 + adj.contrast) / 100;
  const satFactor = (100 + adj.saturation) / 100;
  const vibAmount = adj.vibrance / 100;
  const tempShift = adj.temperature * 0.55;
  const tintShift = adj.tint * 0.45;
  const monoMix = clamp((filterSpec.mono || 0) * mix, 0, 1);
  const sepiaMix = clamp((filterSpec.sepia || 0) * mix, 0, 1);
  const fadeLift = (filterSpec.fade || 0) * mix * 0.7;
  const splitMix = (filterSpec.splitMix || 0) * mix;
  const splitS = filterSpec.splitShadow;
  const splitH = filterSpec.splitHighlight;
  const hasVig = adj.vignette !== 0;
  const vigAmount = adj.vignette / 100;
  const grainAmp = (adj.grain / 100) * 38;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxDist = Math.hypot(cx, cy) || 1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (rgba[i + 3] === 0) continue;

      let r = rgba[i] * expScale + brightShift;
      let g = rgba[i + 1] * expScale + brightShift;
      let b = rgba[i + 2] * expScale + brightShift;

      // Temperature (warm/cool) and tint (green/magenta)
      r += tempShift - tintShift * 0.3;
      g += tintShift;
      b -= tempShift + tintShift * 0.3;

      // Shadows & highlights recovery / boost
      const lumNorm = clamp((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, 0, 1);
      if (adj.shadows !== 0) {
        const w = (1 - lumNorm) * (1 - lumNorm);
        const shift = adj.shadows * 0.85 * w;
        r += shift;
        g += shift;
        b += shift;
      }
      if (adj.highlights !== 0) {
        const w = lumNorm * lumNorm;
        const shift = adj.highlights * 0.85 * w;
        r += shift;
        g += shift;
        b += shift;
      }

      // Contrast & matte lift
      r = (r - 128) * contrastFactor + 128;
      g = (g - 128) * contrastFactor + 128;
      b = (b - 128) * contrastFactor + 128;
      if (fadeLift > 0) {
        r = r + (fadeLift * (255 - r)) / 255;
        g = g + (fadeLift * (255 - g)) / 255;
        b = b + (fadeLift * (255 - b)) / 255;
      }

      // Saturation & vibrance (vibrance weights less-saturated pixels stronger)
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const satRatio = maxC > 0 ? (maxC - minC) / 255 : 0;
      const vibFactor = 1 + vibAmount * (1 - satRatio);
      const totalSat = Math.max(0, satFactor * vibFactor);
      r = luma + (r - luma) * totalSat;
      g = luma + (g - luma) * totalSat;
      b = luma + (b - luma) * totalSat;

      if (monoMix > 0) {
        const m = 0.299 * r + 0.587 * g + 0.114 * b;
        r = r * (1 - monoMix) + m * monoMix;
        g = g * (1 - monoMix) + m * monoMix;
        b = b * (1 - monoMix) + m * monoMix;
      }

      if (sepiaMix > 0) {
        const sr = 0.393 * r + 0.769 * g + 0.189 * b;
        const sg = 0.349 * r + 0.686 * g + 0.168 * b;
        const sb = 0.272 * r + 0.534 * g + 0.131 * b;
        r = r * (1 - sepiaMix) + sr * sepiaMix;
        g = g * (1 - sepiaMix) + sg * sepiaMix;
        b = b * (1 - sepiaMix) + sb * sepiaMix;
      }

      if (splitMix > 0 && splitS && splitH) {
        const hlWeight = clamp((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, 0, 1);
        const shWeight = 1 - hlWeight;
        r += (splitS[0] * shWeight + splitH[0] * hlWeight) * splitMix;
        g += (splitS[1] * shWeight + splitH[1] * hlWeight) * splitMix;
        b += (splitS[2] * shWeight + splitH[2] * hlWeight) * splitMix;
      }

      if (hasVig) {
        const dist = Math.hypot(x - cx, y - cy) / maxDist;
        const falloff = Math.max(0, dist - 0.32) / 0.68;
        const mul = 1 - falloff * falloff * vigAmount * 0.78;
        r *= mul;
        g *= mul;
        b *= mul;
      }

      if (grainAmp > 0) {
        const n = pixelNoise(x, y) * grainAmp;
        r += n;
        g += n;
        b += n;
      }

      rgba[i] = clamp(r, 0, 255);
      rgba[i + 1] = clamp(g, 0, 255);
      rgba[i + 2] = clamp(b, 0, 255);
    }
  }
  return rgba;
}

/** Pixelates a rectangular region of an RGBA buffer by block averaging. */
export function pixelateRgbaRegion(rgba, width, height, rx, ry, rw, rh, blockSize = 12) {
  const x0 = clamp(Math.floor(rx), 0, width);
  const y0 = clamp(Math.floor(ry), 0, height);
  const x1 = clamp(Math.ceil(rx + rw), 0, width);
  const y1 = clamp(Math.ceil(ry + rh), 0, height);
  const step = Math.max(4, Math.round(blockSize));
  for (let by = y0; by < y1; by += step) {
    for (let bx = x0; bx < x1; bx += step) {
      const bw = Math.min(step, x1 - bx);
      const bh = Math.min(step, y1 - by);
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      let cnt = 0;
      for (let py = by; py < by + bh; py += 1) {
        for (let px = bx; px < bx + bw; px += 1) {
          const idx = (py * width + px) * 4;
          sr += rgba[idx];
          sg += rgba[idx + 1];
          sb += rgba[idx + 2];
          sa += rgba[idx + 3];
          cnt += 1;
        }
      }
      if (!cnt) continue;
      const ar = Math.round(sr / cnt);
      const ag = Math.round(sg / cnt);
      const ab = Math.round(sb / cnt);
      const aa = Math.round(sa / cnt);
      for (let py = by; py < by + bh; py += 1) {
        for (let px = bx; px < bx + bw; px += 1) {
          const idx = (py * width + px) * 4;
          rgba[idx] = ar;
          rgba[idx + 1] = ag;
          rgba[idx + 2] = ab;
          rgba[idx + 3] = aa;
        }
      }
    }
  }
}

export function normalizeBox(x1, y1, x2, y2) {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitTestLayer(layer, px, py) {
  if (!layer || layer.hidden) return false;
  if (layer.type === 'arrow' || layer.type === 'line') {
    return pointToSegmentDist(px, py, layer.x1, layer.y1, layer.x2, layer.y2) <= Math.max(10, (layer.width || 6) + 4);
  }
  if (layer.type === 'step') {
    const r = layer.radius || 18;
    return Math.hypot(px - layer.x, py - layer.y) <= r + 6;
  }
  if (layer.type === 'brush') {
    const pts = layer.points || [];
    const tol = Math.max(10, (layer.width || 12) * 0.75);
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      const b = pts[i + 1] || a;
      if (pointToSegmentDist(px, py, a.x, a.y, b.x, b.y) <= tol) return true;
    }
    return false;
  }
  if (layer.type === 'text') {
    const pad = 8;
    const w = layer.boxW || Math.max(60, (layer.text?.length || 4) * (layer.fontSize || 28) * 0.62);
    const h = layer.boxH || (layer.fontSize || 28) * 1.4;
    const left = layer.align === 'center' ? layer.x - w / 2 : layer.align === 'right' ? layer.x - w : layer.x;
    return px >= left - pad && px <= left + w + pad && py >= layer.y - pad && py <= layer.y + h + pad;
  }
  return px >= layer.x - 6 && px <= layer.x + (layer.w || 0) + 6 && py >= layer.y - 6 && py <= layer.y + (layer.h || 0) + 6;
}

export function translateLayer(layer, dx, dy) {
  if (!layer) return layer;
  if (layer.type === 'arrow' || layer.type === 'line') {
    return { ...layer, x1: layer.x1 + dx, y1: layer.y1 + dy, x2: layer.x2 + dx, y2: layer.y2 + dy };
  }
  if (layer.type === 'brush') {
    return { ...layer, points: (layer.points || []).map((p) => ({ x: p.x + dx, y: p.y + dy })) };
  }
  return { ...layer, x: layer.x + dx, y: layer.y + dy };
}

/** Returns bounding box { x, y, w, h } in canvas pixel coordinates for any layer type. */
export function getLayerBounds(layer) {
  if (!layer) return { x: 0, y: 0, w: 0, h: 0 };
  if (layer.type === 'arrow' || layer.type === 'line') {
    return normalizeBox(layer.x1, layer.y1, layer.x2, layer.y2);
  }
  if (layer.type === 'step') {
    const r = layer.radius || 18;
    return { x: layer.x - r, y: layer.y - r, w: r * 2, h: r * 2 };
  }
  if (layer.type === 'brush') {
    const pts = layer.points || [];
    if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
    let minX = pts[0].x;
    let maxX = pts[0].x;
    let minY = pts[0].y;
    let maxY = pts[0].y;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return { x: minX, y: minY, w: Math.max(8, maxX - minX), h: Math.max(8, maxY - minY) };
  }
  if (layer.type === 'text') {
    const w = layer.boxW || Math.max(60, (layer.text?.length || 4) * (layer.fontSize || 28) * 0.62);
    const h = layer.boxH || (layer.fontSize || 28) * 1.4;
    const x = layer.align === 'center' ? layer.x - w / 2 : layer.align === 'right' ? layer.x - w : layer.x;
    return { x, y: layer.y, w, h };
  }
  return { x: layer.x || 0, y: layer.y || 0, w: layer.w || 0, h: layer.h || 0 };
}

/** Returns draggable handle coordinates for the given layer. */
export function getLayerHandles(layer) {
  if (!layer || layer.hidden || layer.type === 'brush') return [];
  if (layer.type === 'arrow' || layer.type === 'line') {
    return [
      { id: 'start', x: layer.x1, y: layer.y1 },
      { id: 'end', x: layer.x2, y: layer.y2 },
    ];
  }
  const b = getLayerBounds(layer);
  if (layer.type === 'step' || layer.type === 'text') {
    return [{ id: 'se', x: b.x + b.w, y: b.y + b.h }];
  }
  return [
    { id: 'nw', x: b.x, y: b.y },
    { id: 'ne', x: b.x + b.w, y: b.y },
    { id: 'sw', x: b.x, y: b.y + b.h },
    { id: 'se', x: b.x + b.w, y: b.y + b.h },
  ];
}

export function hitTestHandle(layer, px, py, tol = 12) {
  for (const handle of getLayerHandles(layer)) {
    if (Math.hypot(px - handle.x, py - handle.y) <= tol) return handle.id;
  }
  return null;
}

export function resizeLayerByHandle(layer, handleId, px, py, minSize = 14) {
  if (!layer || !handleId) return layer;
  if (layer.type === 'arrow' || layer.type === 'line') {
    if (handleId === 'start') return { ...layer, x1: px, y1: py };
    if (handleId === 'end') return { ...layer, x2: px, y2: py };
    return layer;
  }
  if (layer.type === 'step') {
    const r = clamp(Math.round(Math.hypot(px - layer.x, py - layer.y)), 12, 72);
    return { ...layer, radius: r };
  }
  if (layer.type === 'text') {
    const lines = Math.max(1, String(layer.text || '').split('\n').length);
    const fontSize = clamp(Math.round((py - layer.y) / (lines * 1.25)), 12, 160);
    return { ...layer, fontSize };
  }
  let x = layer.x || 0;
  let y = layer.y || 0;
  let w = layer.w || minSize;
  let h = layer.h || minSize;
  const right = x + w;
  const bottom = y + h;
  if (handleId.includes('w')) {
    x = Math.min(px, right - minSize);
    w = right - x;
  } else if (handleId.includes('e')) {
    w = Math.max(minSize, px - x);
  }
  if (handleId.includes('n')) {
    y = Math.min(py, bottom - minSize);
    h = bottom - y;
  } else if (handleId.includes('s')) {
    h = Math.max(minSize, py - y);
  }
  return { ...layer, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}
