// Shared studio canvas renderers, export dialog, layer manager, and inspector controls.
import { el, qs } from './dom.js';
import { clamp, escapeHtml as esc, formatBytes } from './format.js';
import { FORMATS, encodeCanvas, makeCanvas, supportsWebp } from './imaging.js';
import { getLayerBounds, getLayerHandles, pixelateRgbaRegion } from './studio-core.js';
import { button, checkbox, colorInput, download, field, icon, numberInput, row, segmented, select, slider, stack, textInput, toast } from '../ui.js';

export const FONT_FAMILIES = {
  sans: '"Geist", system-ui, -apple-system, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"Geist Mono", ui-monospace, monospace',
  rounded: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
  condensed: 'Impact, "Arial Narrow", sans-serif',
  handwritten: '"Comic Sans MS", "Segoe Print", cursive',
};

export const FONT_OPTIONS = [
  ['sans', 'Sans'],
  ['serif', 'Serif'],
  ['mono', 'Mono'],
  ['rounded', 'Rounded'],
  ['condensed', 'Condensed'],
  ['handwritten', 'Handwritten'],
];

export const WEIGHT_OPTIONS = [
  ['400', 'Regular'],
  ['600', 'Semibold'],
  ['700', 'Bold'],
  ['800', 'Heavy'],
];

export function fontCssFor(layer) {
  const family = FONT_FAMILIES[layer.font] || FONT_FAMILIES.sans;
  const style = layer.italic ? 'italic ' : '';
  const weight = layer.weight || '700';
  const size = Math.max(10, Math.round(layer.fontSize || 28));
  return `${style}${weight} ${size}px ${family}`;
}

/** Draws a single annotation or overlay layer onto a 2D canvas context. */
export function drawLayer(ctx, layer, { imageMap, scale = 1 } = {}) {
  if (!layer || layer.hidden) return;
  ctx.save();

  if (layer.type === 'pixelate') {
    const x = Math.round(layer.x * scale);
    const y = Math.round(layer.y * scale);
    const w = Math.round((layer.w || 0) * scale);
    const h = Math.round((layer.h || 0) * scale);
    if (w > 1 && h > 1) {
      const cw = ctx.canvas.width;
      const ch = ctx.canvas.height;
      const sx = clamp(x, 0, cw);
      const sy = clamp(y, 0, ch);
      const sw = clamp(x + w, 0, cw) - sx;
      const sh = clamp(y + h, 0, ch) - sy;
      if (sw > 1 && sh > 1) {
        const imgData = ctx.getImageData(sx, sy, sw, sh);
        pixelateRgbaRegion(imgData.data, sw, sh, 0, 0, sw, sh, Math.max(6, Math.round((layer.blockSize || 14) * scale)));
        ctx.putImageData(imgData, sx, sy);
      }
    }
    ctx.restore();
    return;
  }

  if (layer.type === 'redact') {
    ctx.fillStyle = layer.color || '#0a0a0a';
    ctx.fillRect(layer.x * scale, layer.y * scale, (layer.w || 0) * scale, (layer.h || 0) * scale);
    ctx.restore();
    return;
  }

  if (layer.type === 'highlight') {
    ctx.globalAlpha = 0.36;
    ctx.fillStyle = layer.color || '#facc15';
    ctx.fillRect(layer.x * scale, layer.y * scale, (layer.w || 0) * scale, (layer.h || 0) * scale);
    ctx.restore();
    return;
  }

  if (layer.type === 'rect' || layer.type === 'ellipse' || layer.type === 'diamond' || layer.type === 'note') {
    const x = layer.x * scale;
    const y = layer.y * scale;
    const w = Math.max(4, (layer.w || 0) * scale);
    const h = Math.max(4, (layer.h || 0) * scale);
    ctx.beginPath();
    if (layer.type === 'ellipse') {
      ctx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
    } else if (layer.type === 'diamond') {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h / 2);
      ctx.lineTo(x + w / 2, y + h);
      ctx.lineTo(x, y + h / 2);
      ctx.closePath();
    } else if (layer.type === 'note') {
      const fold = Math.min(18 * scale, Math.min(w, h) * 0.22);
      ctx.moveTo(x, y);
      ctx.lineTo(x + w - fold, y);
      ctx.lineTo(x + w, y + fold);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    } else {
      const rad = Math.min(Math.max(0, (layer.radius || 0) * scale), Math.min(w, h) / 2);
      ctx.roundRect(x, y, w, h, rad);
    }
    if (layer.fill || layer.type === 'note') {
      ctx.fillStyle = layer.fillColor || layer.color || '#ff3b30';
      ctx.globalAlpha = layer.type === 'note' ? 1 : (layer.fillAlpha ?? 0.25);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (layer.type === 'note') {
      const fold = Math.min(18 * scale, Math.min(w, h) * 0.22);
      ctx.beginPath();
      ctx.moveTo(x + w - fold, y);
      ctx.lineTo(x + w - fold, y + fold);
      ctx.lineTo(x + w, y + fold);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fill();
    }
    if (layer.stroke !== false) {
      ctx.strokeStyle = layer.strokeColor || layer.color || '#ff3b30';
      ctx.lineWidth = Math.max(1, (layer.width || 4) * scale);
      if (layer.dashed) ctx.setLineDash([6 * scale, 4 * scale]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (layer.label) {
      const lSize = clamp(Math.round((layer.fontSize || 15) * scale), 10, 48);
      ctx.font = `600 ${lSize}px ${FONT_FAMILIES[layer.font] || FONT_FAMILIES.sans}`;
      ctx.fillStyle = layer.textColor || (layer.type === 'note' ? '#171717' : '#ffffff');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const maxLineW = Math.max(30, w - 16 * scale);
      const words = String(layer.label).split(/\s+/);
      const lines = [];
      let cur = '';
      for (const word of words) {
        const cand = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(cand).width > maxLineW && cur) {
          lines.push(cur);
          cur = word;
        } else cur = cand;
      }
      if (cur) lines.push(cur);
      const lh = lSize * 1.25;
      const startY = y + h / 2 - ((lines.length - 1) * lh) / 2;
      lines.forEach((ln, idx) => ctx.fillText(ln, x + w / 2, startY + idx * lh));
    }
    ctx.restore();
    return;
  }

  if (layer.type === 'step') {
    const cx = layer.x * scale;
    const cy = layer.y * scale;
    const r = Math.max(10, (layer.radius || 18) * scale);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = Math.max(2, r * 0.35);
    ctx.shadowOffsetY = Math.max(1, r * 0.14);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = layer.color || '#171717';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.5, r * 0.14);
    ctx.strokeStyle = layer.ringColor || '#ffffff';
    ctx.stroke();
    const numStr = String(layer.stepNum ?? 1);
    const numSize = Math.round(r * (numStr.length > 1 ? 0.92 : 1.05));
    ctx.fillStyle = layer.textColor || '#ffffff';
    ctx.font = `700 ${numSize}px ${FONT_FAMILIES.mono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numStr, cx, cy + 0.5);
    ctx.restore();
    return;
  }

  if (layer.type === 'arrow' || layer.type === 'line') {
    const x1 = layer.x1 * scale;
    const y1 = layer.y1 * scale;
    const x2 = layer.x2 * scale;
    const y2 = layer.y2 * scale;
    const lw = Math.max(1.5, (layer.width || 6) * scale);
    ctx.strokeStyle = layer.color || '#ff3b30';
    ctx.fillStyle = layer.color || '#ff3b30';
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const ang = Math.atan2(y2 - y1, x2 - x1);
    const headLen = layer.type === 'arrow' ? Math.max(10 * scale, lw * 2.8) : 0;
    const lineEndX = layer.type === 'arrow' ? x2 - Math.cos(ang) * headLen * 0.65 : x2;
    const lineEndY = layer.type === 'arrow' ? y2 - Math.sin(ang) * headLen * 0.65 : y2;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(lineEndX, lineEndY);
    ctx.stroke();

    if (layer.type === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(ang - Math.PI / 6.5), y2 - headLen * Math.sin(ang - Math.PI / 6.5));
      ctx.lineTo(x2 - headLen * Math.cos(ang + Math.PI / 6.5), y2 - headLen * Math.sin(ang + Math.PI / 6.5));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (layer.type === 'brush') {
    const pts = layer.points || [];
    if (pts.length) {
      ctx.strokeStyle = layer.color || '#ffd43b';
      ctx.lineWidth = Math.max(1, (layer.width || 16) * scale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x * scale, pts[0].y * scale);
      for (let i = 1; i < pts.length; i += 1) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const mx = ((prev.x + curr.x) / 2) * scale;
        const my = ((prev.y + curr.y) / 2) * scale;
        ctx.quadraticCurveTo(prev.x * scale, prev.y * scale, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x * scale, last.y * scale);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (layer.type === 'image' && imageMap) {
    const asset = imageMap.get(layer.imageId);
    if (asset?.source) {
      ctx.drawImage(asset.source, layer.x * scale, layer.y * scale, (layer.w || asset.width) * scale, (layer.h || asset.height) * scale);
    }
    ctx.restore();
    return;
  }

  if (layer.type === 'text') {
    const text = layer.text || 'Text';
    const fontSize = Math.max(10, Math.round((layer.fontSize || 28) * scale));
    const sizedLayer = { ...layer, fontSize };
    ctx.font = fontCssFor(sizedLayer);
    ctx.textBaseline = 'top';
    ctx.textAlign = layer.align || 'left';
    const lines = String(text).split('\n');
    const lineH = fontSize * 1.25;
    const widths = lines.map((line) => ctx.measureText(line).width);
    const maxW = Math.max(24 * scale, ...widths);
    const totalH = lines.length * lineH;
    layer.boxW = maxW / scale;
    layer.boxH = totalH / scale;

    const x = layer.x * scale;
    const y = layer.y * scale;
    const boxX = layer.align === 'center' ? x - maxW / 2 : layer.align === 'right' ? x - maxW : x;

    if (layer.background) {
      const padX = Math.round(fontSize * 0.35);
      const padY = Math.round(fontSize * 0.2);
      ctx.fillStyle = 'rgba(10, 10, 10, 0.78)';
      ctx.beginPath();
      ctx.roundRect(boxX - padX, y - padY, maxW + padX * 2, totalH + padY * 2, Math.max(4, 6 * scale));
      ctx.fill();
    }

    if (layer.shadow) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = Math.max(2, fontSize * 0.22);
      ctx.shadowOffsetY = Math.max(1, fontSize * 0.08);
    }

    lines.forEach((line, idx) => {
      const ly = y + idx * lineH;
      if (layer.outline) {
        ctx.strokeStyle = '#0a0a0a';
        ctx.lineWidth = Math.max(2, fontSize * 0.14);
        ctx.lineJoin = 'round';
        ctx.strokeText(line, x, ly);
      }
      ctx.fillStyle = layer.color || '#ffffff';
      ctx.fillText(line, x, ly);
    });
  }

  ctx.restore();
}

/** Draws a source canvas centered at (cx, cy) with 2D rotation and horizontal/vertical perspective tilt. */
export function drawPerspectiveCanvas(ctx, srcCanvas, cx, cy, drawW, drawH, { rotateDeg = 0, tiltXDeg = 0, tiltYDeg = 0 } = {}) {
  const rad = (rotateDeg * Math.PI) / 180;
  const hasTiltX = Math.abs(tiltXDeg) >= 0.25;
  const hasTiltY = Math.abs(tiltYDeg) >= 0.25;

  if (!hasTiltX && !hasTiltY) {
    ctx.save();
    ctx.translate(cx, cy);
    if (rad) ctx.rotate(rad);
    ctx.drawImage(srcCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
    return;
  }

  // Two-pass projective strip warp: vertical tilt tapers rows, horizontal tilt tapers columns.
  let stage = srcCanvas;
  let stageW = drawW;
  let stageH = drawH;

  if (hasTiltX) {
    const tx = clamp(tiltXDeg, -40, 40) * (Math.PI / 180);
    const scaleY = Math.max(0.45, Math.cos(tx));
    const taper = Math.sin(tx) * 0.36;
    const outW = Math.ceil(stageW * (1 + Math.abs(taper)));
    const outH = Math.max(4, Math.ceil(stageH * scaleY));
    const tmp = makeCanvas(outW, outH);
    const tc = tmp.getContext('2d');
    tc.imageSmoothingQuality = 'high';
    const strips = Math.min(180, Math.max(48, Math.round(outH / 2)));
    for (let i = 0; i < strips; i += 1) {
      const t = i / strips;
      const sy = t * srcCanvas.height;
      const sh = Math.max(1, (srcCanvas.height / strips) + 0.6);
      const widthFactor = 1 + taper * (t - 0.5) * 2;
      const dw = Math.max(1, stageW * widthFactor);
      const dx = (outW - dw) / 2;
      const dy = t * outH;
      const dh = Math.max(1, (outH / strips) + 0.7);
      tc.drawImage(srcCanvas, 0, sy, srcCanvas.width, sh, dx, dy, dw, dh);
    }
    stage = tmp;
    stageW = outW;
    stageH = outH;
  }

  if (hasTiltY) {
    const ty = clamp(tiltYDeg, -40, 40) * (Math.PI / 180);
    const scaleX = Math.max(0.45, Math.cos(ty));
    const taper = Math.sin(ty) * 0.36;
    const outW = Math.max(4, Math.ceil(stageW * scaleX));
    const outH = Math.ceil(stageH * (1 + Math.abs(taper)));
    const tmp = makeCanvas(outW, outH);
    const tc = tmp.getContext('2d');
    tc.imageSmoothingQuality = 'high';
    const strips = Math.min(180, Math.max(48, Math.round(outW / 2)));
    for (let i = 0; i < strips; i += 1) {
      const t = i / strips;
      const sx = t * stage.width;
      const sw = Math.max(1, (stage.width / strips) + 0.6);
      const heightFactor = 1 + taper * (t - 0.5) * 2;
      const dh = Math.max(1, stageH * heightFactor);
      const dy = (outH - dh) / 2;
      const dx = t * outW;
      const dw = Math.max(1, (outW / strips) + 0.7);
      tc.drawImage(stage, sx, 0, sw, stage.height, dx, dy, dw, dh);
    }
    stage = tmp;
    stageW = outW;
    stageH = outH;
  }

  ctx.save();
  ctx.translate(cx, cy);
  if (rad) ctx.rotate(rad);
  ctx.drawImage(stage, -stageW / 2, -stageH / 2, stageW, stageH);
  ctx.restore();
}

/** Export dialog shared by Screenshot Studio and Photo Editor. */
export function openStudioExportDialog({ renderFullCanvas, baseName = 'export', defaultFormat = 'png', onDownloadSvg = null }) {
  const full = renderFullCanvas();
  const srcW = full.width;
  const srcH = full.height;
  const ratio = srcW / Math.max(1, srcH);

  let format = defaultFormat;
  let quality = 90;
  let width = srcW;
  let height = srcH;
  let lockAspect = true;
  let estimateTimer = null;

  const formats = [['png', 'PNG'], ...(supportsWebp() ? [['webp', 'WebP']] : []), ['jpeg', 'JPEG']];
  const fmtSeg = segmented('studio-export-fmt', formats, format, (next) => {
    format = next;
    qualWrap.hidden = format === 'png';
    refreshEstimate();
  });

  const qualSlider = slider({
    label: 'Quality',
    min: 40,
    max: 100,
    step: 1,
    value: quality,
    format: (v) => `${v}%`,
    onInput: (v) => {
      quality = v;
      refreshEstimate();
    },
  });
  const qualWrap = el('div', { hidden: format === 'png' }, qualSlider);

  const wInput = numberInput(width, { min: 1, max: 16000, step: 1, 'aria-label': 'Export width in pixels' });
  const hInput = numberInput(height, { min: 1, max: 16000, step: 1, 'aria-label': 'Export height in pixels' });
  const lockBtn = button('', () => {
    lockAspect = !lockAspect;
    lockBtn.setAttribute('aria-pressed', String(lockAspect));
    lockBtn.setAttribute('aria-label', lockAspect ? 'Unlock aspect ratio' : 'Lock aspect ratio');
    lockBtn.setAttribute('title', lockAspect ? 'Unlock aspect ratio' : 'Lock aspect ratio');
  }, { size: 'sm', icon: 'link', 'aria-pressed': 'true', 'aria-label': 'Unlock aspect ratio', title: 'Unlock aspect ratio' });

  wInput.addEventListener('input', () => {
    const nextW = clamp(Math.round(Number(wInput.value) || 1), 1, 16000);
    width = nextW;
    if (lockAspect) {
      height = Math.max(1, Math.round(nextW / ratio));
      hInput.value = height;
    }
    refreshEstimate();
  });

  hInput.addEventListener('input', () => {
    const nextH = clamp(Math.round(Number(hInput.value) || 1), 1, 16000);
    height = nextH;
    if (lockAspect) {
      width = Math.max(1, Math.round(nextH * ratio));
      wInput.value = width;
    }
    refreshEstimate();
  });

  const presets = el('div', { class: 'chips' },
    [25, 50, 100, 200].map((pct) => button(`${pct}%`, () => {
      width = Math.max(1, Math.round((srcW * pct) / 100));
      height = Math.max(1, Math.round((srcH * pct) / 100));
      wInput.value = width;
      hInput.value = height;
      refreshEstimate();
    }, { size: 'sm' })));

  const sizeReadout = el('span', { class: 'tool-status', 'aria-live': 'polite' }, 'Estimating size...');

  function buildScaledCanvas() {
    if (width === srcW && height === srcH) return full;
    const out = makeCanvas(width, height);
    const c = out.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(full, 0, 0, width, height);
    return out;
  }

  async function encodeCurrent(overrideFormat) {
    const targetFmt = overrideFormat || format;
    const scaled = buildScaledCanvas();
    return encodeCanvas(scaled, { format: targetFmt, quality: quality / 100 });
  }

  function refreshEstimate() {
    clearTimeout(estimateTimer);
    sizeReadout.textContent = `${width} × ${height} px · estimating...`;
    estimateTimer = setTimeout(async () => {
      try {
        const blob = await encodeCurrent();
        sizeReadout.textContent = `${width} × ${height} px · ≈ ${formatBytes(blob.size)}`;
      } catch {
        sizeReadout.textContent = `${width} × ${height} px`;
      }
    }, 180);
  }

  const copyBtn = button('Copy', async () => {
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard image copy is unavailable in this browser.');
      }
      const pngBlob = await encodeCurrent('png');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      toast('Image copied to clipboard');
    } catch (err) {
      toast(err.message || 'Could not copy image to clipboard.', 'error');
    }
  }, { icon: 'copy' });

  const dlBtn = button('Download', async () => {
    try {
      const blob = await encodeCurrent();
      download(blob, `${baseName}.${FORMATS[format].ext}`);
      toast(`Downloaded ${baseName}.${FORMATS[format].ext}`);
      dialog.close();
    } catch (err) {
      toast(err.message || 'Export failed.', 'error');
    }
  }, { variant: 'primary', icon: 'download' });

  const svgBtn = onDownloadSvg
    ? button('SVG', () => {
      onDownloadSvg();
      dialog.close();
    }, { icon: 'code' })
    : null;

  const dialog = el('dialog', { class: 'dialog studio-export-dialog', 'aria-label': 'Export image' },
    el('div', { class: 'studio-dialog__head' },
      el('h2', null, 'Export image'),
      el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close export dialog', onClick: () => dialog.close() }, icon('close', 18))),
    field('Format', fmtSeg),
    qualWrap,
    el('div', { class: 'field' },
      el('span', { class: 'field__label' }, 'Dimensions (px)'),
      el('div', { class: 'studio-dim-row' }, wInput, lockBtn, hInput),
      presets),
    el('p', { class: 'field__hint' }, 'Rendered at full resolution on this device. Metadata such as EXIF and GPS location is not included.'),
    el('div', { class: 'studio-dialog__foot' }, sizeReadout, el('div', { class: 'row' }, svgBtn, copyBtn, dlBtn)));

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    clearTimeout(estimateTimer);
    dialog.remove();
  });

  document.body.append(dialog);
  dialog.showModal();
  refreshEstimate();
}

/** Shared panel builder for Text annotations/layers. */
export function buildTextControls(values, onUpdate) {
  const fontSel = select(FONT_OPTIONS, values.font || 'sans', (v) => onUpdate({ font: v }));
  const weightSel = select(WEIGHT_OPTIONS, String(values.weight || '700'), (v) => onUpdate({ weight: v }));
  const colorPick = colorInput(values.color || '#ffffff', ({ text, valid }) => {
    if (valid) onUpdate({ color: text });
  });
  const alignSeg = segmented(`txt-align-${Math.random().toString(36).slice(2, 7)}`, [
    ['left', 'Left'],
    ['center', 'Center'],
    ['right', 'Right'],
  ], values.align || 'left', (v) => onUpdate({ align: v }));

  const italicChk = checkbox('Italic', Boolean(values.italic), (on) => onUpdate({ italic: on }));
  const shadowChk = checkbox('Shadow', Boolean(values.shadow), (on) => onUpdate({ shadow: on }));
  const bgChk = checkbox('Background', Boolean(values.background), (on) => onUpdate({ background: on }));
  const outlineChk = checkbox('Outline', Boolean(values.outline), (on) => onUpdate({ outline: on }));
  const sizeSl = slider({
    label: 'Size',
    min: 14,
    max: 96,
    step: 1,
    value: values.fontSize || 28,
    format: (v) => `${v}px`,
    onInput: (v) => onUpdate({ fontSize: v }),
  });

  return stack(
    el('div', { class: 'grid-2' }, field('Font', fontSel), field('Weight', weightSel)),
    field('Color', colorPick.el),
    sizeSl,
    field('Alignment', alignSeg),
    el('div', { class: 'checks' }, italicChk, shadowChk, bgChk, outlineChk),
  );
}

/** Shared panel builder for Box / Rectangle / Ellipse layers. */
export function buildShapeControls(values, onUpdate) {
  const fillChk = checkbox('Fill', Boolean(values.fill), (on) => onUpdate({ fill: on }));
  const strokeChk = checkbox('Stroke', values.stroke !== false, (on) => onUpdate({ stroke: on }));
  const colorPick = colorInput(values.color || '#ff3b30', ({ text, valid }) => {
    if (valid) onUpdate({ color: text, strokeColor: text, fillColor: text });
  });
  const widthSl = slider({
    label: 'Stroke width',
    min: 1,
    max: 24,
    step: 1,
    value: values.width || 4,
    format: (v) => `${v}px`,
    onInput: (v) => onUpdate({ width: v }),
  });
  const radSl = slider({
    label: 'Corner radius',
    min: 0,
    max: 48,
    step: 1,
    value: values.radius || 8,
    format: (v) => `${v}px`,
    onInput: (v) => onUpdate({ radius: v }),
  });

  return stack(
    el('div', { class: 'checks' }, fillChk, strokeChk),
    field('Color', colorPick.el),
    widthSl,
    radSl,
  );
}

/** Shared panel builder for Arrow / Line layers. */
export function buildLineControls(values, onUpdate) {
  const colorPick = colorInput(values.color || '#ff3b30', ({ text, valid }) => {
    if (valid) onUpdate({ color: text });
  });
  const widthSl = slider({
    label: 'Width',
    min: 2,
    max: 28,
    step: 1,
    value: values.width || 6,
    format: (v) => `${v}px`,
    onInput: (v) => onUpdate({ width: v }),
  });
  return stack(field('Color', colorPick.el), widthSl);
}

/** Draws dashed selection box and corner/endpoint handles onto an overlay or preview canvas. */
export function drawSelectionHandles(ctx, layer, scale = 1) {
  if (!layer || layer.hidden) return;
  const b = getLayerBounds(layer);
  const handles = getLayerHandles(layer);
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect((b.x - 4) * scale, (b.y - 4) * scale, Math.max(8, (b.w + 8) * scale), Math.max(8, (b.h + 8) * scale));
  ctx.setLineDash([]);
  ctx.strokeStyle = '#0a0a0a';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#ffffff';
  for (const h of handles) {
    const hx = Math.round(h.x * scale);
    const hy = Math.round(h.y * scale);
    ctx.fillRect(hx - 4, hy - 4, 8, 8);
    ctx.strokeRect(hx - 4, hy - 4, 8, 8);
  }
  ctx.restore();
}

/** Shared panel builder for numbered Step callout badges. */
export function buildStepControls(values, onUpdate) {
  const numIn = numberInput(values.stepNum ?? 1, {
    min: 1,
    max: 99,
    step: 1,
    onInput: () => onUpdate({ stepNum: clamp(Math.round(Number(numIn.value) || 1), 1, 99) }),
  });
  const bgPick = colorInput(values.color || '#171717', ({ text, valid }) => {
    if (valid) onUpdate({ color: text });
  });
  const txtPick = colorInput(values.textColor || '#ffffff', ({ text, valid }) => {
    if (valid) onUpdate({ textColor: text });
  });
  const radSl = slider({
    label: 'Badge size',
    min: 12,
    max: 44,
    step: 1,
    value: values.radius || 18,
    format: (v) => `${v}px`,
    onInput: (v) => onUpdate({ radius: v }),
  });
  return stack(
    field('Step number', numIn),
    el('div', { class: 'grid-2' }, field('Badge fill', bgPick.el), field('Text color', txtPick.el)),
    radSl,
  );
}

/** Shared bottom zoom control widget across studio workspaces. */
export function buildZoomBar({ onZoomOut, onPreset, onZoomIn, onFit, initialLabel = 'Fit' } = {}) {
  const labelEl = el('span', { class: 'studio__zoom-val' }, initialLabel);
  const zoomBar = el('div', { class: 'studio__zoom' },
    button('', () => onZoomOut?.(), { size: 'sm', icon: 'zoomOut', 'aria-label': 'Zoom out', title: 'Zoom out' }),
    [0.25, 0.5, 1, 2].map((f) => button(`${f * 100}%`, () => onPreset?.(f), { size: 'sm' })),
    button('', () => onZoomIn?.(), { size: 'sm', icon: 'zoomIn', 'aria-label': 'Zoom in', title: 'Zoom in' }),
    button('', () => onFit?.(), { size: 'sm', icon: 'maximize', 'aria-label': 'Fit to screen', title: 'Fit to screen' }),
    labelEl);
  return { el: zoomBar, setLabel: (txt) => { labelEl.textContent = txt; } };
}

/** Shared localStorage custom preset saver / loader / remover widget for studios. */
export function buildPresetManager({ storageKey, readCurrent, applyPreset, title = 'Saved presets' } = {}) {
  const readAll = () => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((p) => p && typeof p.name === 'string' && p.data) : [];
      }
      const legacyKey = storageKey.replace(/^getthetools:/, 'allinone:');
      if (legacyKey !== storageKey) {
        const oldRaw = localStorage.getItem(legacyKey);
        if (oldRaw !== null) {
          const oldParsed = JSON.parse(oldRaw);
          if (Array.isArray(oldParsed)) {
            localStorage.setItem(storageKey, JSON.stringify(oldParsed));
            return oldParsed.filter((p) => p && typeof p.name === 'string' && p.data);
          }
        }
      }
      return [];
    } catch {
      return [];
    }
  };
  const writeAll = (list) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(list.slice(0, 20)));
      document.dispatchEvent(new CustomEvent('getthetools:savedchange'));
    } catch {
      // Storage full or unavailable
    }
  };

  const nameIn = textInput('', { placeholder: 'Preset name', 'aria-label': `${title} name` });
  const listHost = el('div', { class: 'studio-presets__list' });
  const paint = () => {
    const list = readAll();
    if (!list.length) {
      listHost.replaceChildren(el('p', { class: 'field__hint' }, 'Save your favorite setup here for 1-click reuse.'));
      return;
    }
    listHost.replaceChildren(...list.map((item) => (
      el('div', { class: 'studio-preset-pill' },
        el('button', {
          type: 'button',
          class: 'studio-preset-pill__apply',
          onClick: () => {
            applyPreset?.(structuredClone(item.data));
            toast(`Applied preset: ${item.name}`);
          },
        }, item.name),
        el('button', {
          type: 'button',
          class: 'studio-preset-pill__del',
          'aria-label': `Delete preset ${item.name}`,
          onClick: () => {
            writeAll(readAll().filter((p) => p.id !== item.id));
            paint();
          },
        }, icon('close', 12)))
    )));
  };

  const saveBtn = button('Save', () => {
    const label = nameIn.value.trim() || `Preset ${readAll().length + 1}`;
    const list = readAll().filter((p) => p.name.toLowerCase() !== label.toLowerCase());
    list.unshift({ id: `p-${Date.now().toString(36)}`, name: label.slice(0, 32), data: structuredClone(readCurrent()) });
    writeAll(list);
    nameIn.value = '';
    paint();
    toast(`Saved preset: ${label}`);
  }, { size: 'sm', icon: 'bookmark' });

  const onSaved = () => paint();
  document.addEventListener('getthetools:savedchange', onSaved);
  paint();

  return {
    el: el('div', { class: 'studio__section' },
      el('h3', { class: 'options__title' }, title),
      el('div', { class: 'studio-preset-form' }, nameIn, saveBtn),
      listHost),
    refresh: paint,
    cleanup: () => document.removeEventListener('getthetools:savedchange', onSaved),
  };
}

/** Renders interactive list of annotations/layers with select, reorder, visibility, and delete controls. */
export function renderLayerList(container, layers, {
  selectedId,
  onSelect,
  onDelete,
  onMove,
  onToggleVis,
  emptyText,
  titlePrefix = 'Layers',
} = {}) {
  const head = el('h3', { class: 'options__title' }, `${titlePrefix} (${layers.length})`);
  if (!layers.length) {
    container.replaceChildren(head, el('p', { class: 'field__hint' }, emptyText));
    return;
  }

  const list = el('ul', { class: 'studio-layers' }, layers.map((layer, idx) => {
    const label = layer.type === 'text'
      ? `Text: ${(layer.text || '').slice(0, 18) || 'Label'}`
      : layer.type === 'step'
        ? `Step #${layer.stepNum ?? 1}`
        : layer.label
          ? `${layer.type[0].toUpperCase()}${layer.type.slice(1)}: ${String(layer.label).slice(0, 14)}`
          : `${layer.type[0].toUpperCase()}${layer.type.slice(1)}`;
    const isSel = layer.id === selectedId;
    const itemBtn = el('button', {
      type: 'button',
      class: `studio-layer__name${isSel ? ' is-selected' : ''}`,
      onClick: () => onSelect?.(layer.id),
    }, label);

    const actions = [
      onToggleVis && button('', () => onToggleVis(layer.id), {
        size: 'sm',
        icon: layer.hidden ? 'eyeOff' : 'eye',
        'aria-label': layer.hidden ? `Show ${label}` : `Hide ${label}`,
        title: layer.hidden ? 'Show layer' : 'Hide layer',
      }),
      onMove && idx > 0 && button('', () => onMove(layer.id, -1), { size: 'sm', icon: 'arrowUp', 'aria-label': `Move ${label} down`, title: 'Move back' }),
      onMove && idx < layers.length - 1 && button('', () => onMove(layer.id, 1), { size: 'sm', icon: 'arrowDown', 'aria-label': `Move ${label} up`, title: 'Bring forward' }),
      button('', () => onDelete?.(layer.id), { size: 'sm', icon: 'trash', 'aria-label': `Delete ${label}`, title: 'Delete' }),
    ].filter(Boolean);

    return el('li', { class: `studio-layer${isSel ? ' is-selected' : ''}${layer.hidden ? ' is-hidden' : ''}` },
      itemBtn,
      el('div', { class: 'studio-layer__acts' }, actions));
  }));

  container.replaceChildren(head, list);
}

/** Attaches Ctrl+V image paste support and returns a cleanup callback. */
export function wireImagePaste(onImageFile) {
  const onPaste = (event) => {
    if (event.target?.closest?.('input[type="text"], input[type="search"], textarea')) return;
    const items = [...(event.clipboardData?.items || [])];
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    event.preventDefault();
    onImageFile(file);
  };
  document.addEventListener('paste', onPaste);
  return () => document.removeEventListener('paste', onPaste);
}
