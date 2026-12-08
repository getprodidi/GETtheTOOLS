import { el, qs } from '../lib/dom.js';
import { clamp, fileStem, formatBytes } from '../lib/format.js';
import { encodeCanvas, fitInside, loadImage, makeCanvas } from '../lib/imaging.js';
import {
  DEFAULT_ADJUSTMENTS, PHOTO_FILTERS,
  hitTestHandle, hitTestLayer, isDefaultAdjustments, normalizeBox,
  processPhotoPixels, resizeLayerByHandle, translateLayer,
} from '../lib/studio-core.js';
import {
  buildLineControls, buildPresetManager, buildShapeControls, buildTextControls,
  buildZoomBar, drawLayer, drawPerspectiveCanvas, drawSelectionHandles,
  openStudioExportDialog, renderLayerList, wireImagePaste,
} from '../lib/studio-ui.js';
import {
  button, colorInput, field, fileDrop, icon, pickFiles,
  segmented, slider, stack, textInput, toast,
} from '../ui.js';

const MIN_CROP = 12;

const RAIL_GROUPS = [
  [
    { id: 'select', label: 'Select & move', icon: 'cursor' },
    { id: 'crop', label: 'Crop, rotate & perspective', icon: 'crop' },
  ],
  [
    { id: 'adjust', label: 'Adjust', icon: 'sliders' },
    { id: 'filters', label: 'Filters', icon: 'filterRings' },
  ],
  [
    { id: 'text', label: 'Text', icon: 'type' },
    { id: 'rect', label: 'Rectangle', icon: 'square' },
    { id: 'ellipse', label: 'Ellipse', icon: 'circle' },
    { id: 'arrow', label: 'Arrow', icon: 'arrowUpRight' },
    { id: 'line', label: 'Line', icon: 'minus' },
    { id: 'brush', label: 'Brush', icon: 'pen' },
    { id: 'eraser', label: 'Eraser', icon: 'eraser' },
  ],
  [
    { id: 'frame', label: 'Frame & border', icon: 'frame' },
    { id: 'layers', label: 'Layers', icon: 'layers' },
    { id: 'add-image', label: 'Add image layer', icon: 'image', actionOnly: true },
  ],
];

const ADJUST_GROUPS = [
  {
    title: 'Light',
    sliders: [
      ['exposure', 'Exposure', -100, 100],
      ['brightness', 'Brightness', -100, 100],
      ['contrast', 'Contrast', -100, 100],
      ['highlights', 'Highlights', -100, 100],
      ['shadows', 'Shadows', -100, 100],
    ],
  },
  {
    title: 'Color',
    sliders: [
      ['saturation', 'Saturation', -100, 100],
      ['vibrance', 'Vibrance', -100, 100],
      ['temperature', 'Temperature', -100, 100],
      ['tint', 'Tint', -100, 100],
    ],
  },
  {
    title: 'Detail',
    sliders: [
      ['sharpness', 'Sharpness', 0, 100],
      ['blur', 'Blur', 0, 100],
    ],
  },
  {
    title: 'Effects',
    sliders: [
      ['vignette', 'Vignette', -100, 100],
      ['grain', 'Grain', 0, 100],
    ],
  },
];

const CROP_ASPECTS = [
  ['free', 'Free'],
  ['original', 'Original'],
  ['1', '1:1'],
  ['1.3333', '4:3'],
  ['1.5', '3:2'],
  ['1.7778', '16:9'],
  ['0.8', '4:5'],
  ['0.5625', '9:16'],
];

function makeSamplePhoto() {
  const c = makeCanvas(800, 520);
  const ctx = c.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 340);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.55, '#1d4ed8');
  sky.addColorStop(1, '#fb923c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 800, 520);

  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(580, 175, 48, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(0, 360);
  ctx.lineTo(190, 230);
  ctx.lineTo(390, 340);
  ctx.lineTo(590, 210);
  ctx.lineTo(800, 325);
  ctx.lineTo(800, 520);
  ctx.lineTo(0, 520);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(0, 405);
  ctx.lineTo(280, 315);
  ctx.lineTo(510, 415);
  ctx.lineTo(800, 345);
  ctx.lineTo(800, 520);
  ctx.lineTo(0, 520);
  ctx.closePath();
  ctx.fill();
  return c;
}

const clone = (v) => JSON.parse(JSON.stringify(v));

export default {
  mount(root, ctx) {
    const view = el('div', { class: 'stack' });
    root.append(view);

    let editor = null;
    let pasteCleanup = null;

    const openFile = async (file) => {
      try {
        const img = await loadImage(file);
        openLoaded(img, fileStem(file.name), file.size);
      } catch (err) {
        toast(err.message || 'Could not decode image.', 'error');
      }
    };

    const openSample = () => {
      const c = makeSamplePhoto();
      openLoaded({ source: c, width: c.width, height: c.height, close: () => {} }, 'sample-landscape', 0);
    };

    function openLoaded(imageObj, stemName, fileSizeBytes) {
      editor?.destroy();
      editor = createPhotoEditor(imageObj, stemName, fileSizeBytes, {
        onNew: showDropzone,
        onOpenFile: openFile,
      });
      view.replaceChildren(editor.el);
    }

    function showDropzone() {
      editor?.destroy();
      editor = null;
      const drop = fileDrop({
        accept: 'image/*',
        multiple: false,
        label: 'Drop a photo to edit',
        hint: 'JPG, PNG, WebP, GIF, SVG, or paste a screenshot. Everything stays in this browser.',
        buttonLabel: 'Choose file',
        onFiles: ([file]) => openFile(file),
      });
      drop.el.append(el('div', { class: 'studio__drop-hints' },
        el('span', null, 'or paste with Ctrl+V'),
        button('Load example photo', openSample, { size: 'sm' })));
      view.replaceChildren(drop.el);
    }

    pasteCleanup = wireImagePaste(openFile);
    ctx.onCleanup(() => {
      pasteCleanup?.();
      editor?.destroy();
    });

    if (ctx.files?.[0]) openFile(ctx.files[0]);
    else showDropzone();
  },
};

function createPhotoEditor(image, baseName, sourceBytes, { onNew, onOpenFile }) {
  const state = {
    ops: [],
    transform: { straighten: 0, perspV: 0, perspH: 0 },
    adjust: { ...DEFAULT_ADJUSTMENTS },
    filterId: 'original',
    filterIntensity: 100,
    frame: { style: 'none', color: '#ffffff', widthPct: 4, radiusPct: 0 },
    layers: [],
  };

  let activeTool = 'adjust';
  let selectedId = null;
  let seq = 1;
  let zoomMode = 'fit'; // 'fit' or numeric factor (0.25 .. 3)
  let currentDisplayScale = 1;
  let spacePan = false;
  let cropRect = null;
  let cropAspect = 'free';
  let cropDrag = null;
  let drawOp = null;

  const layerImages = new Map();

  const defaults = {
    text: { text: 'Caption', font: 'sans', weight: '700', color: '#ffffff', fontSize: 36, align: 'center', italic: false, shadow: true, background: false, outline: false },
    rect: { color: '#ff4d4f', strokeColor: '#ff4d4f', fillColor: '#ff4d4f', fill: false, stroke: true, width: 8, radius: 12 },
    ellipse: { color: '#ff4d4f', strokeColor: '#ff4d4f', fillColor: '#ff4d4f', fill: false, stroke: true, width: 8 },
    arrow: { color: '#ff4d4f', width: 10 },
    line: { color: '#ff4d4f', width: 10 },
    brush: { color: '#ffd43b', width: 16 },
  };

  // History stack
  const history = [];
  let historyIndex = -1;
  function snapshot(label = 'Edit') {
    history.splice(historyIndex + 1);
    history.push({ label, state: clone(state) });
    if (history.length > 40) history.shift();
    historyIndex = history.length - 1;
    syncBarButtons();
  }
  function restore(idx) {
    if (idx < 0 || idx >= history.length) return;
    historyIndex = idx;
    const snap = clone(history[idx].state);
    Object.assign(state, snap);
    if (selectedId && !state.layers.some((l) => l.id === selectedId)) selectedId = null;
    cropRect = null;
    invalidateBase();
    syncBarButtons();
    renderPanel();
    paint();
  }

  // ---------- Pixel & Geometry Pipeline ----------

  function applyStructuralOp(src, op) {
    if (op.type === 'rotate') {
      const out = makeCanvas(src.height, src.width);
      const c = out.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.translate(out.width / 2, out.height / 2);
      c.rotate((op.degrees * Math.PI) / 180);
      c.drawImage(src, -src.width / 2, -src.height / 2);
      return out;
    }
    if (op.type === 'flip') {
      const out = makeCanvas(src.width, src.height);
      const c = out.getContext('2d');
      c.translate(op.axis === 'h' ? src.width : 0, op.axis === 'v' ? src.height : 0);
      c.scale(op.axis === 'h' ? -1 : 1, op.axis === 'v' ? -1 : 1);
      c.drawImage(src, 0, 0);
      return out;
    }
    if (op.type === 'crop') {
      const w = clamp(Math.round(op.width), 1, src.width);
      const h = clamp(Math.round(op.height), 1, src.height);
      const x = clamp(Math.round(op.x), 0, Math.max(0, src.width - w));
      const y = clamp(Math.round(op.y), 0, Math.max(0, src.height - h));
      const out = makeCanvas(w, h);
      out.getContext('2d').drawImage(src, x, y, w, h, 0, 0, w, h);
      return out;
    }
    return src;
  }

  function buildTransformedCanvas(maxSide = Infinity) {
    let base = makeCanvas(image.width, image.height);
    base.getContext('2d').drawImage(image.source, 0, 0);
    for (const op of state.ops) base = applyStructuralOp(base, op);

    const fullW = base.width;
    const fullH = base.height;
    const fit = Number.isFinite(maxSide) ? fitInside(fullW, fullH, maxSide, maxSide) : { width: fullW, height: fullH };
    const sized = fit.width === fullW && fit.height === fullH ? base : (() => {
      const s = makeCanvas(fit.width, fit.height);
      const sc = s.getContext('2d');
      sc.imageSmoothingQuality = 'high';
      sc.drawImage(base, 0, 0, fit.width, fit.height);
      return s;
    })();

    const { straighten, perspV, perspH } = state.transform;
    const hasTransform = Math.abs(straighten) >= 0.25 || Math.abs(perspV) >= 0.5 || Math.abs(perspH) >= 0.5;
    if (!hasTransform) return { canvas: sized, fullWidth: fullW, fullHeight: fullH };

    const out = makeCanvas(sized.width, sized.height);
    const oc = out.getContext('2d');
    const tiltX = (perspV / 100) * 32;
    const tiltY = (perspH / 100) * 32;
    const absRad = (Math.abs(straighten) * Math.PI) / 180;
    const coverScale = Math.cos(absRad) + (Math.max(sized.width, sized.height) / Math.min(sized.width, sized.height)) * Math.sin(absRad);
    const expand = 1 + Math.max(Math.abs(tiltX), Math.abs(tiltY)) * 0.012;
    const totalScale = Math.max(1, coverScale * expand);
    drawPerspectiveCanvas(oc, sized, out.width / 2, out.height / 2, sized.width * totalScale, sized.height * totalScale, {
      rotateDeg: straighten,
      tiltXDeg: tiltX,
      tiltYDeg: tiltY,
    });
    return { canvas: out, fullWidth: fullW, fullHeight: fullH };
  }

  let cachedPreviewKey = '';
  let cachedPreviewToned = null;
  let fullDims = { width: image.width, height: image.height };

  function invalidateBase() {
    cachedPreviewKey = '';
    cachedPreviewToned = null;
  }

  function renderTonedPhoto(maxSide = Infinity) {
    const { canvas: geom, fullWidth, fullHeight } = buildTransformedCanvas(maxSide);
    fullDims = { width: fullWidth, height: fullHeight };
    const needsPixels = !isDefaultAdjustments(state.adjust) || state.filterId !== 'original';
    if (!needsPixels) return geom;

    const c = geom.getContext('2d', { willReadFrequently: true });
    const imgData = c.getImageData(0, 0, geom.width, geom.height);
    processPhotoPixels(imgData.data, geom.width, geom.height, state.adjust, state.filterId, state.filterIntensity);
    c.putImageData(imgData, 0, 0);
    return geom;
  }

  function getPreviewBase() {
    const key = JSON.stringify({
      ops: state.ops,
      transform: state.transform,
      adjust: state.adjust,
      filterId: state.filterId,
      filterIntensity: state.filterIntensity,
    });
    if (key === cachedPreviewKey && cachedPreviewToned) return cachedPreviewToned;
    cachedPreviewToned = renderTonedPhoto(1080);
    cachedPreviewKey = key;
    return cachedPreviewToned;
  }

  function composeFullOutput({ baseCanvas, coordScale = 1, includeSelection = false } = {}) {
    const photoW = baseCanvas.width;
    const photoH = baseCanvas.height;

    const fStyle = state.frame.style;
    const borderPx = fStyle === 'none' ? 0 : Math.round(Math.min(photoW, photoH) * (state.frame.widthPct / 100));
    const polaroidExtra = fStyle === 'polaroid' ? Math.max(borderPx * 2, Math.round(Math.min(photoW, photoH) * 0.14)) : 0;
    const outW = photoW + borderPx * 2;
    const outH = photoH + borderPx * 2 + polaroidExtra;

    const out = makeCanvas(outW, outH);
    const c = out.getContext('2d');
    const outerRadius = fStyle === 'none'
      ? Math.round(Math.min(outW, outH) * (state.frame.radiusPct / 100))
      : Math.round(Math.min(outW, outH) * (state.frame.radiusPct / 100));

    c.save();
    if (outerRadius > 0) {
      c.beginPath();
      c.roundRect(0, 0, outW, outH, outerRadius);
      c.clip();
    }

    if (fStyle !== 'none') {
      c.fillStyle = state.frame.color || '#ffffff';
      c.fillRect(0, 0, outW, outH);
    }

    c.save();
    if (fStyle !== 'none' && outerRadius > 0) {
      const innerR = Math.max(0, outerRadius - borderPx * 0.4);
      c.beginPath();
      c.roundRect(borderPx, borderPx, photoW, photoH, innerR);
      c.clip();
    }
    c.drawImage(baseCanvas, borderPx, borderPx);

    // Draw all non-destructive layers inside photo bounds (transformed from full-res coordinates)
    c.save();
    c.translate(borderPx, borderPx);
    for (const layer of state.layers) {
      drawLayer(c, layer, { imageMap: layerImages, scale: coordScale });
    }
    if (drawOp?.draft) {
      drawLayer(c, drawOp.draft, { imageMap: layerImages, scale: coordScale });
    }

    if (includeSelection && selectedId) {
      const sel = state.layers.find((l) => l.id === selectedId);
      if (sel && !sel.hidden) drawSelectionHandles(c, sel, coordScale);
    }
    c.restore();
    c.restore();
    c.restore();

    return { canvas: out, borderPx, coordScale, fullOutW: Math.round(fullDims.width + (fStyle === 'none' ? 0 : Math.round(Math.min(fullDims.width, fullDims.height) * (state.frame.widthPct / 100)) * 2)), fullOutH: Math.round(fullDims.height + (fStyle === 'none' ? 0 : Math.round(Math.min(fullDims.width, fullDims.height) * (state.frame.widthPct / 100)) * 2) + (fStyle === 'polaroid' ? Math.max(Math.round(Math.min(fullDims.width, fullDims.height) * (state.frame.widthPct / 100)) * 2, Math.round(Math.min(fullDims.width, fullDims.height) * 0.14)) : 0)) };
  }

  function renderFullCanvas() {
    const baseFull = renderTonedPhoto(Infinity);
    return composeFullOutput({ baseCanvas: baseFull, coordScale: 1, includeSelection: false }).canvas;
  }

  // ---------- DOM & Toolbar ----------

  const previewCanvas = el('canvas', { 'aria-label': 'Photo preview canvas' });
  const cropLayer = el('div', { class: 'crop-layer', hidden: true });
  const cropReadout = el('span', { class: 'studio__crop-readout' });
  const cropBox = el('div', { class: 'crop-box' },
    ...['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((h) => el('span', { class: `crop-handle crop-handle--${h}`, 'data-handle': h })),
    cropReadout);
  cropLayer.append(cropBox);

  const frameBox = el('div', { class: 'studio__frame' }, previewCanvas, cropLayer);
  const viewport = el('div', { class: 'studio__viewport' }, frameBox);
  const zoomBar = buildZoomBar({
    onZoomOut: () => setZoom(Math.max(0.15, currentDisplayScale * 0.8)),
    onPreset: (z) => setZoom(z),
    onZoomIn: () => setZoom(Math.min(4, currentDisplayScale * 1.25)),
    onFit: () => setZoom('fit'),
    initialLabel: '100%',
  });

  const stage = el('div', { class: 'studio__stage' }, viewport, zoomBar.el);
  const panel = el('aside', { class: 'studio__panel', 'aria-label': 'Photo editor inspector' });
  const dimFoot = el('span', { class: 'studio__foot-status' });

  const undoBtn = button('Undo', () => restore(historyIndex - 1), { size: 'sm', icon: 'undo' });
  const redoBtn = button('Redo', () => restore(historyIndex + 1), { size: 'sm', icon: 'redo' });
  const historyBtn = button('History', () => setTool(activeTool === 'history' ? 'adjust' : 'history'), { size: 'sm', icon: 'clock' });
  const resetAllBtn = button('Reset all', () => {
    state.ops = [];
    state.transform = { straighten: 0, perspV: 0, perspH: 0 };
    state.adjust = { ...DEFAULT_ADJUSTMENTS };
    state.filterId = 'original';
    state.filterIntensity = 100;
    state.frame = { style: 'none', color: '#ffffff', widthPct: 4, radiusPct: 0 };
    state.layers = [];
    selectedId = null;
    cropRect = null;
    invalidateBase();
    snapshot('Reset all');
    renderPanel();
    paint();
  }, { size: 'sm', icon: 'refresh' });
  const openAnotherBtn = button('New', () => onNew(), { size: 'sm', icon: 'folder' });
  const pickAnotherBtn = button('Open image', () => pickFiles({ accept: 'image/*' }).then(([f]) => f && onOpenFile(f)), { size: 'sm', icon: 'upload' });
  const sendBtn = button('Send to tool', async () => {
    const full = renderFullCanvas();
    const blob = await encodeCanvas(full, { format: 'png', quality: 0.92 });
    const { openSendFilesDialog } = await import('../app/chain.js');
    openSendFilesDialog([new File([blob], `${baseName}-edited.png`, { type: 'image/png' })]);
  }, { size: 'sm', icon: 'arrowRight' });
  const exportBtn = button('Export', () => openStudioExportDialog({
    renderFullCanvas,
    baseName: `${baseName}-edited`,
  }), { size: 'sm', variant: 'primary', icon: 'download' });

  const railButtons = new Map();
  const rail = el('div', { class: 'studio__rail', role: 'toolbar', 'aria-label': 'Photo editor tools' },
    RAIL_GROUPS.flatMap((group, gIdx) => {
      const nodes = group.map((t) => {
        const btn = el('button', {
          type: 'button',
          class: `studio__tool${t.id === activeTool ? ' is-active' : ''}`,
          'aria-label': t.label,
          title: t.label,
          'aria-pressed': t.actionOnly ? undefined : String(t.id === activeTool),
          onClick: () => (t.id === 'add-image' ? addImageLayer() : setTool(t.id)),
        }, icon(t.icon, 18));
        if (!t.actionOnly) railButtons.set(t.id, btn);
        return btn;
      });
      if (gIdx < RAIL_GROUPS.length - 1) nodes.push(el('span', { class: 'studio__rail-sep', 'aria-hidden': 'true' }));
      return nodes;
    }));

  async function addImageLayer() {
    const [file] = await pickFiles({ accept: 'image/*' });
    if (!file) return;
    try {
      const img = await loadImage(file);
      const id = `img${seq += 1}`;
      layerImages.set(id, img);
      const fit = fitInside(img.width, img.height, Math.round(fullDims.width * 0.45), Math.round(fullDims.height * 0.45));
      const layer = {
        id: `l${seq += 1}`,
        type: 'image',
        imageId: id,
        x: Math.round((fullDims.width - fit.width) / 2),
        y: Math.round((fullDims.height - fit.height) / 2),
        w: fit.width,
        h: fit.height,
      };
      state.layers.push(layer);
      selectedId = layer.id;
      setTool('select');
      snapshot();
      paint();
    } catch (err) {
      toast(err.message || 'Could not load overlay image.', 'error');
    }
  }

  function syncBarButtons() {
    undoBtn.disabled = historyIndex <= 0;
    redoBtn.disabled = historyIndex >= history.length - 1;
    historyBtn.textContent = `History (${history.length})`;
    historyBtn.classList.toggle('is-active', activeTool === 'history');
  }

  function setZoom(next) {
    zoomMode = next;
    paint();
  }

  function setTool(next) {
    activeTool = next;
    for (const [id, btn] of railButtons) {
      const on = id === next;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    cropLayer.hidden = next !== 'crop';
    if (next === 'crop') cropRect = null;
    if (next !== 'select' && next !== 'layers') selectedId = null;
    renderPanel();
    paint();
  }

  let previewBorderPx = 0;
  let previewCoordScale = 1;

  function paint() {
    const base = getPreviewBase();
    const coordScale = base.width / Math.max(1, fullDims.width);
    const composed = composeFullOutput({ baseCanvas: base, coordScale, includeSelection: true });
    previewBorderPx = composed.borderPx;
    previewCoordScale = coordScale;

    previewCanvas.width = composed.canvas.width;
    previewCanvas.height = composed.canvas.height;
    previewCanvas.getContext('2d').drawImage(composed.canvas, 0, 0);

    const maxW = Math.max(180, viewport.clientWidth - 24);
    const maxH = Math.max(180, Math.min(520, window.innerHeight * 0.6));
    const fitScale = Math.min(maxW / composed.fullOutW, maxH / composed.fullOutH);
    const displayScale = zoomMode === 'fit' ? fitScale : zoomMode;
    currentDisplayScale = displayScale;

    const cssW = Math.max(1, Math.round(composed.fullOutW * displayScale));
    const cssH = Math.max(1, Math.round(composed.fullOutH * displayScale));
    previewCanvas.style.width = `${cssW}px`;
    previewCanvas.style.height = `${cssH}px`;
    zoomBar.setLabel(`${Math.round(displayScale * 100)}%`);

    if (!cropLayer.hidden) {
      fitCropBox();
      placeCropBox();
    }

    const sizeTxt = sourceBytes ? ` · ${formatBytes(sourceBytes)}` : '';
    dimFoot.textContent = `${image.width} × ${image.height} -> ${composed.fullOutW} × ${composed.fullOutH}${sizeTxt} · ${Math.round(displayScale * 100)}%`;
  }

  // ---------- Crop Overlay ----------

  function cropBounds() {
    return { w: previewCanvas.clientWidth, h: previewCanvas.clientHeight };
  }

  function fitCropBox() {
    const limit = cropBounds();
    if (!cropRect) {
      let w = limit.w * 0.84;
      let h = limit.h * 0.84;
      const ratio = cropAspect === 'original'
        ? fullDims.width / Math.max(1, fullDims.height)
        : cropAspect === 'free' ? null : Number(cropAspect);
      if (ratio) {
        if (w / h > ratio) w = h * ratio;
        else h = w / ratio;
      }
      cropRect = { x: (limit.w - w) / 2, y: (limit.h - h) / 2, w, h };
    }
    cropRect.w = Math.min(Math.max(MIN_CROP, cropRect.w), limit.w);
    cropRect.h = Math.min(Math.max(MIN_CROP, cropRect.h), limit.h);
    cropRect.x = clamp(cropRect.x, 0, Math.max(0, limit.w - cropRect.w));
    cropRect.y = clamp(cropRect.y, 0, Math.max(0, limit.h - cropRect.h));
  }

  function placeCropBox() {
    cropBox.style.left = `${cropRect.x}px`;
    cropBox.style.top = `${cropRect.y}px`;
    cropBox.style.width = `${cropRect.w}px`;
    cropBox.style.height = `${cropRect.h}px`;
    const limit = cropBounds();
    const pxW = Math.max(1, Math.round((cropRect.w / Math.max(1, limit.w)) * fullDims.width));
    const pxH = Math.max(1, Math.round((cropRect.h / Math.max(1, limit.h)) * fullDims.height));
    cropReadout.textContent = `${pxW} × ${pxH}`;
  }

  cropBox.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    cropBox.setPointerCapture(event.pointerId);
    cropDrag = {
      handle: event.target.closest('.crop-handle')?.dataset.handle ?? 'move',
      x: event.clientX,
      y: event.clientY,
      start: { ...cropRect },
    };
  });

  cropBox.addEventListener('pointermove', (event) => {
    if (!cropDrag) return;
    const dx = event.clientX - cropDrag.x;
    const dy = event.clientY - cropDrag.y;
    const limit = cropBounds();
    if (cropDrag.handle === 'move') {
      cropRect = {
        ...cropDrag.start,
        x: clamp(cropDrag.start.x + dx, 0, Math.max(0, limit.w - cropDrag.start.w)),
        y: clamp(cropDrag.start.y + dy, 0, Math.max(0, limit.h - cropDrag.start.h)),
      };
      placeCropBox();
      return;
    }

    const s = cropDrag.start;
    let left = s.x;
    let top = s.y;
    let right = s.x + s.w;
    let bottom = s.y + s.h;
    if (cropDrag.handle.includes('w')) left = clamp(s.x + dx, 0, right - MIN_CROP);
    if (cropDrag.handle.includes('e')) right = clamp(s.x + s.w + dx, left + MIN_CROP, limit.w);
    if (cropDrag.handle.includes('n')) top = clamp(s.y + dy, 0, bottom - MIN_CROP);
    if (cropDrag.handle.includes('s')) bottom = clamp(s.y + s.h + dy, top + MIN_CROP, limit.h);

    const ratio = cropAspect === 'original'
      ? fullDims.width / Math.max(1, fullDims.height)
      : cropAspect === 'free' ? null : Number(cropAspect);

    if (ratio) {
      let w = right - left;
      let h = bottom - top;
      if (w / h > ratio) w = h * ratio;
      else h = w / ratio;
      if (cropDrag.handle.includes('w')) left = right - w;
      else right = left + w;
      if (cropDrag.handle.includes('n')) top = bottom - h;
      else bottom = top + h;
    }
    cropRect = {
      x: clamp(left, 0, limit.w - MIN_CROP),
      y: clamp(top, 0, limit.h - MIN_CROP),
      w: clamp(right - left, MIN_CROP, limit.w),
      h: clamp(bottom - top, MIN_CROP, limit.h),
    };
    placeCropBox();
  });

  const endCropDrag = () => { cropDrag = null; };
  cropBox.addEventListener('pointerup', endCropDrag);
  cropBox.addEventListener('pointercancel', endCropDrag);

  // ---------- Inspector Panels ----------

  const colorPresetMgr = buildPresetManager({
    storageKey: 'getthetools:pe-presets',
    title: 'Color presets',
    readCurrent: () => clone({ adjust: state.adjust, filterId: state.filterId, filterIntensity: state.filterIntensity }),
    applyPreset: (saved) => {
      state.adjust = { ...DEFAULT_ADJUSTMENTS, ...(saved.adjust || {}) };
      state.filterId = saved.filterId || 'original';
      state.filterIntensity = saved.filterIntensity ?? 100;
      invalidateBase();
      snapshot('Apply preset');
      renderPanel();
      paint();
    },
  });

  function renderPanel() {
    panel.replaceChildren();
    syncBarButtons();

    if (activeTool === 'history') {
      const list = el('div', { class: 'studio-history' },
        history.map((entry, idx) => el('button', {
          type: 'button',
          class: `studio-history__btn${idx === historyIndex ? ' is-current' : ''}`,
          onClick: () => restore(idx),
        }, el('span', null, entry.label), el('span', { class: 'studio-history__idx' }, `#${idx + 1}`))));
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, `Edit history (${history.length})`)),
        list,
        el('p', { class: 'field__hint' }, 'Click any step to jump straight to that edit state.')));
      return;
    }

    if (activeTool === 'adjust') {
      const topBar = el('div', { class: 'studio__section-head' },
        el('span', { class: 'studio__section-title' }, 'Adjustments'),
        button('Reset', () => {
          state.adjust = { ...DEFAULT_ADJUSTMENTS };
          invalidateBase();
          snapshot();
          renderPanel();
          paint();
        }, { size: 'sm' }));
      panel.append(el('section', { class: 'studio__section' },
        topBar,
        el('p', { class: 'field__hint' }, 'Double-click any label to reset it. Edits are non-destructive.')));

      for (const group of ADJUST_GROUPS) {
        const sec = el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, group.title)));
        for (const [key, label, min, max] of group.sliders) {
          const sl = slider({
            label,
            min,
            max,
            step: 1,
            value: state.adjust[key],
            format: (v) => `${v}`,
            onInput: (v) => {
              state.adjust[key] = v;
              invalidateBase();
              paint();
            },
          });
          const rng = qs('input[type="range"]', sl);
          rng.addEventListener('change', snapshot);
          qs('.field__label', sl).addEventListener('dblclick', () => {
            state.adjust[key] = 0;
            rng.value = '0';
            qs('output', sl).textContent = '0';
            invalidateBase();
            snapshot();
            paint();
          });
          sec.append(sl);
        }
        panel.append(sec);
      }
      panel.append(colorPresetMgr.el);
      colorPresetMgr.refresh();
      return;
    }

    if (activeTool === 'filters') {
      const thumbFit = fitInside(image.width, image.height, 96, 72);
      const baseThumb = makeCanvas(thumbFit.width, thumbFit.height);
      baseThumb.getContext('2d').drawImage(image.source, 0, 0, thumbFit.width, thumbFit.height);
      const basePixels = baseThumb.getContext('2d').getImageData(0, 0, thumbFit.width, thumbFit.height).data;

      const cards = PHOTO_FILTERS.map((preset) => {
        const tc = makeCanvas(thumbFit.width, thumbFit.height);
        const tctx = tc.getContext('2d');
        const copy = new Uint8ClampedArray(basePixels);
        if (preset.id !== 'original') processPhotoPixels(copy, thumbFit.width, thumbFit.height, DEFAULT_ADJUSTMENTS, preset.id, 100);
        tctx.putImageData(new ImageData(copy, thumbFit.width, thumbFit.height), 0, 0);
        return el('button', {
          type: 'button',
          class: `studio__filter-card${state.filterId === preset.id ? ' is-active' : ''}`,
          'aria-pressed': String(state.filterId === preset.id),
          onClick: () => {
            state.filterId = preset.id;
            invalidateBase();
            snapshot();
            renderPanel();
            paint();
          },
        }, tc, el('span', null, preset.name));
      });

      const sec = el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Filters')),
        el('div', { class: 'studio__filters' }, cards));

      if (state.filterId !== 'original') {
        const intSl = slider({
          label: 'Intensity',
          min: 0,
          max: 100,
          step: 1,
          value: state.filterIntensity,
          format: (v) => `${v}%`,
          onInput: (v) => {
            state.filterIntensity = v;
            invalidateBase();
            paint();
          },
        });
        qs('input[type="range"]', intSl).addEventListener('change', snapshot);
        sec.append(intSl);
      }
      panel.append(sec, colorPresetMgr.el);
      colorPresetMgr.refresh();
      return;
    }

    if (activeTool === 'crop') {
      const aspectGrid = el('div', { class: 'chips' },
        CROP_ASPECTS.map(([val, lbl]) => button(lbl, () => {
          cropAspect = val;
          cropRect = null;
          renderPanel();
          paint();
        }, { size: 'sm', 'aria-pressed': String(cropAspect === val) })));

      const rotRow = el('div', { class: 'studio__icon-row' },
        button('', () => { state.ops.push({ type: 'rotate', degrees: -90 }); cropRect = null; invalidateBase(); snapshot(); paint(); }, { icon: 'rotate', 'aria-label': 'Rotate 90° left', title: 'Rotate 90° left' }),
        button('', () => { state.ops.push({ type: 'rotate', degrees: 90 }); cropRect = null; invalidateBase(); snapshot(); paint(); }, { icon: 'rotateCw', 'aria-label': 'Rotate 90° right', title: 'Rotate 90° right' }),
        button('', () => { state.ops.push({ type: 'flip', axis: 'h' }); invalidateBase(); snapshot(); paint(); }, { icon: 'flipH', 'aria-label': 'Flip horizontal', title: 'Flip horizontal' }),
        button('', () => { state.ops.push({ type: 'flip', axis: 'v' }); invalidateBase(); snapshot(); paint(); }, { icon: 'flipV', 'aria-label': 'Flip vertical', title: 'Flip vertical' }));

      const straightSl = slider({
        label: 'Straighten',
        min: -45,
        max: 45,
        step: 0.5,
        value: state.transform.straighten,
        format: (v) => `${v}°`,
        onInput: (v) => { state.transform.straighten = v; invalidateBase(); paint(); },
      });
      const pvSl = slider({
        label: 'Vertical',
        min: -100,
        max: 100,
        step: 1,
        value: state.transform.perspV,
        format: (v) => `${v}`,
        onInput: (v) => { state.transform.perspV = v; invalidateBase(); paint(); },
      });
      const phSl = slider({
        label: 'Horizontal',
        min: -100,
        max: 100,
        step: 1,
        value: state.transform.perspH,
        format: (v) => `${v}`,
        onInput: (v) => { state.transform.perspH = v; invalidateBase(); paint(); },
      });
      [straightSl, pvSl, phSl].forEach((s) => qs('input[type="range"]', s).addEventListener('change', snapshot));

      const applyCrop = () => {
        if (!cropRect) return;
        const limit = cropBounds();
        const baseW = Math.max(1, previewCanvas.width);
        const borderRatio = previewBorderPx / baseW;
        const borderCss = borderRatio * limit.w;
        const photoCssW = Math.max(1, limit.w - borderCss * 2);
        const photoCssH = Math.max(1, limit.h - borderCss * 2 - (state.frame.style === 'polaroid' ? limit.h * 0.14 : 0));
        const x = clamp(Math.round(((cropRect.x - borderCss) / photoCssW) * fullDims.width), 0, fullDims.width - 1);
        const y = clamp(Math.round(((cropRect.y - borderCss) / photoCssH) * fullDims.height), 0, fullDims.height - 1);
        const w = clamp(Math.round((cropRect.w / photoCssW) * fullDims.width), 1, fullDims.width - x);
        const h = clamp(Math.round((cropRect.h / photoCssH) * fullDims.height), 1, fullDims.height - y);
        if (w >= 4 && h >= 4 && (w < fullDims.width || h < fullDims.height)) {
          state.ops.push({ type: 'crop', x, y, width: w, height: h });
          cropRect = null;
          invalidateBase();
          snapshot();
        }
        setTool('adjust');
      };

      const resetCrop = () => {
        state.transform = { straighten: 0, perspV: 0, perspH: 0 };
        cropAspect = 'free';
        cropRect = null;
        invalidateBase();
        snapshot();
        renderPanel();
        paint();
      };

      panel.append(
        el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Aspect ratio')),
          aspectGrid),
        el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Rotate & flip')),
          rotRow,
          straightSl),
        el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Perspective')),
          pvSl,
          phSl,
          el('div', { class: 'row' },
            button('Reset', resetCrop, { size: 'sm' }),
            button('Apply crop', applyCrop, { size: 'sm', variant: 'primary', icon: 'check' })),
          el('p', { class: 'field__hint' }, 'Drag the handles to crop. Hold Space to pan when zoomed.')),
      );
      return;
    }

    if (activeTool === 'frame') {
      const styleSeg = segmented('pe-frame-style', [
        ['none', 'None'],
        ['border', 'Border'],
        ['polaroid', 'Polaroid'],
      ], state.frame.style, (v) => {
        state.frame.style = v;
        snapshot();
        renderPanel();
        paint();
      });

      const sec = el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' },
          el('span', { class: 'studio__section-title' }, 'Frame & border'),
          state.frame.style !== 'none' && button('Reset', () => {
            state.frame = { style: 'none', color: '#ffffff', widthPct: 4, radiusPct: 0 };
            snapshot();
            renderPanel();
            paint();
          }, { size: 'sm' })),
        styleSeg);

      if (state.frame.style !== 'none') {
        const pick = colorInput(state.frame.color, ({ text, valid }) => {
          if (valid) { state.frame.color = text; paint(); }
        });
        const wSl = slider({
          label: 'Width',
          min: 1,
          max: 20,
          step: 1,
          value: state.frame.widthPct,
          format: (v) => `${v}%`,
          onInput: (v) => { state.frame.widthPct = v; paint(); },
        });
        qs('input[type="range"]', wSl).addEventListener('change', snapshot);
        sec.append(field('Frame color', pick.el), wSl);
      }

      const rSl = slider({
        label: 'Corner radius',
        min: 0,
        max: 25,
        step: 1,
        value: state.frame.radiusPct,
        format: (v) => `${v}%`,
        onInput: (v) => { state.frame.radiusPct = v; paint(); },
      });
      qs('input[type="range"]', rSl).addEventListener('change', snapshot);
      sec.append(rSl);
      panel.append(sec, colorPresetMgr.el);
      colorPresetMgr.refresh();
      return;
    }

    // Drawing, Shapes, Text, Eraser, Select, or Layers panels
    const sel = selectedId ? state.layers.find((l) => l.id === selectedId) : null;

    if (sel?.type === 'text' || activeTool === 'text') {
      const target = sel?.type === 'text' ? sel : defaults.text;
      const textVal = textInput(target.text || 'Caption', {
        'aria-label': 'Layer text',
        onInput: () => { target.text = textVal.value || ' '; paint(); },
        onChange: snapshot,
      });
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, sel ? 'Selected text' : 'New text')),
        field('Text', textVal),
        buildTextControls(target, (patch) => { Object.assign(target, patch); paint(); snapshot(); })));
    } else if (sel?.type === 'rect' || sel?.type === 'ellipse' || activeTool === 'rect' || activeTool === 'ellipse') {
      const target = (sel?.type === 'rect' || sel?.type === 'ellipse') ? sel : defaults[activeTool === 'ellipse' ? 'ellipse' : 'rect'];
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, sel ? 'Selected shape' : 'New shape')),
        buildShapeControls(target, (patch) => { Object.assign(target, patch); paint(); snapshot(); })));
    } else if (sel?.type === 'arrow' || sel?.type === 'line' || activeTool === 'arrow' || activeTool === 'line') {
      const target = (sel?.type === 'arrow' || sel?.type === 'line') ? sel : defaults[activeTool === 'line' ? 'line' : 'arrow'];
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, sel ? 'Selected line' : 'New line')),
        buildLineControls(target, (patch) => { Object.assign(target, patch); paint(); snapshot(); })));
    } else if (activeTool === 'brush' || activeTool === 'eraser') {
      const target = defaults.brush;
      const col = colorInput(target.color, ({ text, valid }) => { if (valid) target.color = text; });
      const sz = slider({ label: activeTool === 'eraser' ? 'Eraser size' : 'Brush size', min: 2, max: 64, step: 1, value: target.width, format: (v) => `${v}px`, onInput: (v) => { target.width = v; } });
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, activeTool === 'eraser' ? 'Eraser' : 'New brush stroke')),
        activeTool === 'brush' && field('Brush color', col.el),
        sz,
        activeTool === 'eraser' && el('p', { class: 'field__hint' }, 'The eraser removes brush strokes only; your photo is never altered.')));
    }

    const layerSec = el('section', { class: 'studio__section' });
    if (activeTool === 'layers') {
      layerSec.append(button('Add image layer', addImageLayer, { size: 'sm', icon: 'image' }));
    }
    const listWrap = el('div', { class: 'stack' });
    renderLayerList(listWrap, state.layers, {
      selectedId,
      titlePrefix: 'Layers',
      emptyText: 'Add text, shapes, arrows, drawings, or images. They appear here as non-destructive layers above the photo.',
      onSelect: (id) => { selectedId = id; renderPanel(); paint(); },
      onToggleVis: (id) => {
        const l = state.layers.find((x) => x.id === id);
        if (l) { l.hidden = !l.hidden; snapshot(); renderPanel(); paint(); }
      },
      onMove: (id, delta) => {
        const idx = state.layers.findIndex((x) => x.id === id);
        const next = idx + delta;
        if (idx < 0 || next < 0 || next >= state.layers.length) return;
        const [item] = state.layers.splice(idx, 1);
        state.layers.splice(next, 0, item);
        snapshot();
        renderPanel();
        paint();
      },
      onDelete: (id) => {
        state.layers = state.layers.filter((x) => x.id !== id);
        if (selectedId === id) selectedId = null;
        snapshot();
        renderPanel();
        paint();
      },
    });
    layerSec.append(listWrap);
    panel.append(layerSec);
  }

  // ---------- Canvas Pointer Interaction ----------

  function photoCoords(event) {
    const rect = previewCanvas.getBoundingClientRect();
    const canvasX = (event.clientX - rect.left) * (previewCanvas.width / Math.max(1, rect.width));
    const canvasY = (event.clientY - rect.top) * (previewCanvas.height / Math.max(1, rect.height));
    const photoX = (canvasX - previewBorderPx) / Math.max(0.01, previewCoordScale);
    const photoY = (canvasY - previewBorderPx) / Math.max(0.01, previewCoordScale);
    return {
      x: clamp(photoX, 0, fullDims.width),
      y: clamp(photoY, 0, fullDims.height),
    };
  }

  previewCanvas.addEventListener('pointerdown', (event) => {
    if (spacePan) {
      event.preventDefault();
      previewCanvas.setPointerCapture(event.pointerId);
      drawOp = { mode: 'pan', x: event.clientX, y: event.clientY, sl: viewport.scrollLeft, st: viewport.scrollTop };
      return;
    }
    if (activeTool === 'adjust' || activeTool === 'filters' || activeTool === 'frame' || activeTool === 'crop') return;
    event.preventDefault();
    previewCanvas.setPointerCapture(event.pointerId);
    const pt = photoCoords(event);

    const selHit = selectedId ? state.layers.find((l) => l.id === selectedId) : null;
    if (selHit && activeTool !== 'brush' && activeTool !== 'eraser') {
      const hId = hitTestHandle(selHit, pt.x, pt.y, 16 / Math.max(0.05, previewCoordScale));
      if (hId) {
        drawOp = { mode: 'resize', id: selHit.id, handleId: hId, moved: false };
        return;
      }
    }

    if (activeTool === 'select' || activeTool === 'layers') {
      const hit = [...state.layers].reverse().find((l) => hitTestLayer(l, pt.x, pt.y));
      selectedId = hit ? hit.id : null;
      if (hit) drawOp = { mode: 'move', id: hit.id, sx: pt.x, sy: pt.y, orig: clone(hit), moved: false };
      renderPanel();
      paint();
      return;
    }

    if (activeTool === 'text') {
      const layer = { id: `l${seq += 1}`, type: 'text', x: pt.x, y: pt.y, ...clone(defaults.text) };
      state.layers.push(layer);
      selectedId = layer.id;
      snapshot();
      renderPanel();
      paint();
      return;
    }

    if (activeTool === 'arrow' || activeTool === 'line') {
      drawOp = { mode: 'draw', draft: { id: `l${seq += 1}`, type: activeTool, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, ...clone(defaults[activeTool]) } };
      return;
    }

    if (activeTool === 'rect' || activeTool === 'ellipse') {
      drawOp = { mode: 'draw', sx: pt.x, sy: pt.y, draft: { id: `l${seq += 1}`, type: activeTool, x: pt.x, y: pt.y, w: 0, h: 0, ...clone(defaults[activeTool]) } };
      return;
    }

    if (activeTool === 'brush') {
      drawOp = { mode: 'draw', draft: { id: `l${seq += 1}`, type: 'brush', points: [pt], ...clone(defaults.brush) } };
      return;
    }

    if (activeTool === 'eraser') {
      const before = state.layers.length;
      state.layers = state.layers.filter((l) => !(l.type === 'brush' && hitTestLayer(l, pt.x, pt.y)));
      drawOp = { mode: 'erase', erased: state.layers.length !== before };
      paint();
    }
  });

  previewCanvas.addEventListener('pointermove', (event) => {
    if (!drawOp) return;
    if (drawOp.mode === 'pan') {
      viewport.scrollLeft = drawOp.sl - (event.clientX - drawOp.x);
      viewport.scrollTop = drawOp.st - (event.clientY - drawOp.y);
      return;
    }
    const pt = photoCoords(event);
    if (drawOp.mode === 'resize') {
      drawOp.moved = true;
      const idx = state.layers.findIndex((l) => l.id === drawOp.id);
      if (idx >= 0) state.layers[idx] = resizeLayerByHandle(state.layers[idx], drawOp.handleId, pt.x, pt.y);
      paint();
      return;
    }
    if (drawOp.mode === 'move') {
      const dx = pt.x - drawOp.sx;
      const dy = pt.y - drawOp.sy;
      if (Math.hypot(dx, dy) > 1) drawOp.moved = true;
      const idx = state.layers.findIndex((l) => l.id === drawOp.id);
      if (idx >= 0) state.layers[idx] = translateLayer(drawOp.orig, dx, dy);
      paint();
      return;
    }
    if (drawOp.mode === 'erase') {
      const before = state.layers.length;
      state.layers = state.layers.filter((l) => !(l.type === 'brush' && hitTestLayer(l, pt.x, pt.y)));
      if (state.layers.length !== before) { drawOp.erased = true; paint(); }
      return;
    }
    const d = drawOp.draft;
    if (d.type === 'arrow' || d.type === 'line') {
      d.x2 = pt.x;
      d.y2 = pt.y;
    } else if (d.type === 'brush') {
      const last = d.points[d.points.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2) d.points.push(pt);
    } else {
      const box = normalizeBox(drawOp.sx, drawOp.sy, pt.x, pt.y);
      d.x = box.x; d.y = box.y; d.w = box.w; d.h = box.h;
    }
    paint();
  });

  const finishDraw = () => {
    if (!drawOp) return;
    if ((drawOp.mode === 'move' || drawOp.mode === 'resize') && drawOp.moved) { snapshot(drawOp.mode === 'resize' ? 'Resize layer' : 'Move layer'); renderPanel(); }
    else if (drawOp.mode === 'erase' && drawOp.erased) { snapshot('Erase brush stroke'); renderPanel(); }
    else if (drawOp.mode === 'draw') {
      const d = drawOp.draft;
      const valid = (d.type === 'arrow' || d.type === 'line')
        ? Math.hypot(d.x2 - d.x1, d.y2 - d.y1) >= 6
        : d.type === 'brush'
          ? d.points.length >= 2
          : d.w >= 6 && d.h >= 6;
      if (valid) {
        state.layers.push(d);
        selectedId = d.id;
        snapshot();
        renderPanel();
      }
    }
    drawOp = null;
    paint();
  };

  previewCanvas.addEventListener('pointerup', finishDraw);
  previewCanvas.addEventListener('pointercancel', finishDraw);

  const shell = el('div', { class: 'studio' },
    el('div', { class: 'studio__bar' },
      el('span', { class: 'studio__bar-title' }, baseName),
      undoBtn, redoBtn, historyBtn, resetAllBtn, openAnotherBtn, pickAnotherBtn, sendBtn, exportBtn),
    el('div', { class: 'studio__workspace' }, rail, stage, panel),
    el('div', { class: 'studio__foot' },
      dimFoot,
      el('span', null, 'Runs in this browser · nothing uploaded')));

  const onKeyDown = (event) => {
    if (event.code === 'Space' && !event.target?.closest?.('input, textarea, select, button')) {
      spacePan = true;
    }
    if (event.target?.closest?.('input, textarea, select')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) restore(historyIndex + 1);
      else restore(historyIndex - 1);
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      restore(historyIndex + 1);
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
      event.preventDefault();
      state.layers = state.layers.filter((l) => l.id !== selectedId);
      selectedId = null;
      snapshot();
      renderPanel();
      paint();
    }
  };
  const onKeyUp = (event) => {
    if (event.code === 'Space') spacePan = false;
  };
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);

  const ro = new ResizeObserver(() => paint());
  ro.observe(stage);

  snapshot('Initial photo');
  renderPanel();
  paint();

  return {
    el: shell,
    destroy() {
      ro.disconnect();
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      colorPresetMgr.cleanup();
      image.close?.();
      for (const asset of layerImages.values()) asset.close?.();
      layerImages.clear();
    },
  };
}
