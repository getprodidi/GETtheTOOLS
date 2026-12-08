// Decoding, drawing and encoding pictures with the browser's canvas.
import { clamp, fileExt } from './format.js';

export const FORMATS = {
  png: { mime: 'image/png', ext: 'png', label: 'PNG', lossy: false },
  jpeg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPEG', lossy: true },
  webp: { mime: 'image/webp', ext: 'webp', label: 'WebP', lossy: true },
};

/** Canvas filters are unsupported in some browsers; those get pixel-by-pixel adjustments instead. */
export const supportsFilter = (() => {
  try {
    const context = document.createElement('canvas').getContext('2d');
    context.filter = 'blur(1px)';
    return context.filter === 'blur(1px)';
  } catch {
    return false;
  }
})();

export const supportsWebp = () => document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');

// An SVG without width and height has no pixel size, so one is taken from its viewBox.
async function sizedSvgBlob(file) {
  const text = await file.text();
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) {
    throw new Error(`${file.name} is not a valid SVG file.`);
  }
  if (!svg.getAttribute('width') || !svg.getAttribute('height')) {
    const box = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    svg.setAttribute('width', String(Math.round(box[2] || 1024)));
    svg.setAttribute('height', String(Math.round(box[3] || 1024)));
  }
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
}

const fromObjectUrl = (blob) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(url);
    resolve(image);
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    reject(new Error('The browser could not decode this image.'));
  };
  image.src = url;
});

/** Decodes a picture into a drawable image at its full pixel size. Call close() when finished. */
export async function loadImage(file) {
  const isSvg = file.type === 'image/svg+xml' || fileExt(file.name) === 'svg';
  const blob = isSvg ? await sizedSvgBlob(file) : file;
  let source;
  try {
    source = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    try {
      source = await fromObjectUrl(blob);
    } catch (err) {
      throw new Error(`${file.name}: ${err.message}`);
    }
  }
  const width = source.naturalWidth ?? source.width;
  const height = source.naturalHeight ?? source.height;
  if (!width || !height) throw new Error(`${file.name} has no pixel size, so it cannot be drawn.`);
  return { source, width, height, close: () => source.close?.() };
}

export function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

/**
 * A small square JPEG of the picture, for the Recent list. Fills the frame the way a cover
 * would and paints white first, so transparent logos and SVGs stay readable in the JPEG.
 */
export async function thumbnailDataUrl(file, size = 88) {
  const image = await loadImage(file);
  try {
    const scale = Math.max(size / image.width, size / image.height);
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = makeCanvas(size, size);
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.drawImage(image.source, (size - width) / 2, (size - height) / 2, width, height);
    return canvas.toDataURL('image/jpeg', 0.6);
  } finally {
    image.close();
  }
}

/** The size of a width × height picture scaled down to fit inside the limits. Never scales up. */
export function fitInside(width, height, maxWidth, maxHeight) {
  const ratio = Math.min(maxWidth ? maxWidth / width : Infinity, maxHeight ? maxHeight / height : Infinity, 1);
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

export function toneFilter({ brightness = 100, contrast = 100, saturate = 100, filter = 'none' } = {}) {
  const parts = [`brightness(${brightness / 100})`, `contrast(${contrast / 100})`, `saturate(${saturate / 100})`];
  if (filter === 'grayscale') parts.push('grayscale(1)');
  else if (filter === 'sepia') parts.push('sepia(1)');
  else if (filter === 'invert') parts.push('invert(1)');
  return parts.join(' ');
}

/** Draws a source onto the context with tone adjustments applied. */
export function drawToned(context, source, tone, width, height) {
  if (supportsFilter) {
    context.filter = toneFilter(tone);
    context.drawImage(source, 0, 0, width, height);
    context.filter = 'none';
    return;
  }
  context.drawImage(source, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  const brightness = (tone.brightness ?? 100) / 100;
  const contrast = (tone.contrast ?? 100) / 100;
  const saturation = (tone.saturate ?? 100) / 100;
  const adjust = (value, luma) => clamp((((luma + (value - luma) * saturation) * brightness - 128) * contrast) + 128, 0, 255);
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];
    if (tone.filter === 'grayscale') r = g = b = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    else if (tone.filter === 'sepia') [r, g, b] = [0.393 * r + 0.769 * g + 0.189 * b, 0.349 * r + 0.686 * g + 0.168 * b, 0.272 * r + 0.534 * g + 0.131 * b];
    else if (tone.filter === 'invert') [r, g, b] = [255 - r, 255 - g, 255 - b];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    data[i] = adjust(r, luma);
    data[i + 1] = adjust(g, luma);
    data[i + 2] = adjust(b, luma);
  }
  context.putImageData(new ImageData(data, width, height), 0, 0);
}

export function drawToCanvas(source, width, height, { maxWidth, maxHeight, background, tone } = {}) {
  const size = fitInside(width, height, maxWidth, maxHeight);
  const canvas = makeCanvas(size.width, size.height);
  const context = canvas.getContext('2d', { willReadFrequently: !supportsFilter });
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.imageSmoothingQuality = 'high';
  if (tone) drawToned(context, source, tone, canvas.width, canvas.height);
  else context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(`The browser could not encode ${mime}.`))), mime, quality);
  });
}

/** Encodes a canvas as PNG, JPEG or WebP. JPEG is flattened onto the background colour. */
export async function encodeCanvas(canvas, { format = 'png', quality = 0.85, background = '#ffffff' } = {}) {
  const spec = FORMATS[format] ?? FORMATS.png;
  let output = canvas;
  if (spec.mime === 'image/jpeg') {
    output = makeCanvas(canvas.width, canvas.height);
    const context = output.getContext('2d');
    context.fillStyle = background;
    context.fillRect(0, 0, output.width, output.height);
    context.drawImage(canvas, 0, 0);
  }
  return canvasToBlob(output, spec.mime, spec.lossy ? quality : undefined);
}

/** The encoding a file already has, or null when it is something the canvas cannot write. */
export function sourceFormat(file) {
  if (file.type === 'image/jpeg') return 'jpeg';
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  const ext = fileExt(file.name);
  if (ext === 'jpg' || ext === 'jpeg') return 'jpeg';
  if (ext === 'png') return 'png';
  return ext === 'webp' ? 'webp' : null;
}
