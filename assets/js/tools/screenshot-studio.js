import { el } from '../lib/dom.js';
import { clamp, fileStem } from '../lib/format.js';
import { encodeCanvas, loadImage, makeCanvas } from '../lib/imaging.js';
import {
  ASPECT_RATIOS, GRADIENT_PRESETS, SOLID_PRESETS,
  fitCanvasAspect, hitTestHandle, hitTestLayer, normalizeBox,
  resizeLayerByHandle, translateLayer,
} from '../lib/studio-core.js';
import {
  buildLineControls, buildPresetManager, buildShapeControls, buildStepControls,
  buildTextControls, buildZoomBar, drawLayer, drawPerspectiveCanvas,
  drawSelectionHandles, openStudioExportDialog, renderLayerList, wireImagePaste,
} from '../lib/studio-ui.js';
import {
  button, colorInput, field, fileDrop, icon, pickFiles,
  segmented, slider, stack, textInput, toast,
} from '../ui.js';

const TOOLS = [
  { id: 'design', label: 'Design', icon: 'palette' },
  { id: 'select', label: 'Select & move', icon: 'cursor' },
  { id: 'step', label: 'Step badge', icon: 'hash' },
  { id: 'arrow', label: 'Arrow', icon: 'arrowUpRight' },
  { id: 'text', label: 'Text', icon: 'type' },
  { id: 'rect', label: 'Box', icon: 'square' },
  { id: 'highlight', label: 'Highlight', icon: 'highlighter' },
  { id: 'redact', label: 'Redact', icon: 'eyeOff' },
  { id: 'pixelate', label: 'Pixelate', icon: 'grid' },
];

function makeSampleCanvas() {
  const c = makeCanvas(720, 420);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#262626';
  ctx.lineWidth = 1;
  for (let x = 40; x < 720; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 420); ctx.stroke(); }
  ctx.fillStyle = '#fafafa';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('GETtheTOOLS Local Build', 48, 84);
  ctx.fillStyle = '#a3a3a3';
  ctx.font = '16px monospace';
  ctx.fillText('629 static pages · 0 external calls · offline ready', 48, 120);
  ctx.fillStyle = '#171717';
  ctx.fillRect(48, 156, 624, 210);
  ctx.strokeStyle = '#404040';
  ctx.strokeRect(48, 156, 624, 210);
  ctx.fillStyle = '#e5e5e5';
  ctx.font = '15px monospace';
  ctx.fillText('$ node scripts/build-pages.mjs', 74, 206);
  ctx.fillStyle = '#34d399';
  ctx.fillText('PASS  all 629 routes built cleanly', 74, 244);
  return c;
}

function cloneState(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export default {
  mount(root, ctx) {
    const view = el('div', { class: 'stack' });
    root.append(view);

    let studio = null;
    let pasteCleanup = null;

    const openImage = async (file) => {
      try {
        const img = await loadImage(file);
        openSource(img, fileStem(file.name));
      } catch (err) {
        toast(err.message || 'Could not load screenshot.', 'error');
      }
    };

    const openSample = () => {
      const c = makeSampleCanvas();
      openSource({ source: c, width: c.width, height: c.height, close: () => {} }, 'example-screenshot');
    };

    function openSource(sourceObj, baseName) {
      studio?.destroy();
      studio = createStudio(sourceObj, baseName, {
        onNew: showDropzone,
        onOpenFile: openImage,
      });
      view.replaceChildren(studio.el);
    }

    function showDropzone() {
      studio?.destroy();
      studio = null;
      const drop = fileDrop({
        accept: 'image/*',
        multiple: false,
        label: 'Drop or paste a screenshot',
        hint: 'Add a window frame, background, shadow, perspective, and annotations. Your files stay on this device.',
        buttonLabel: 'Choose file',
        onFiles: ([file]) => openImage(file),
      });
      const extras = el('div', { class: 'studio__drop-hints' },
        el('span', null, 'or paste with Ctrl+V'),
        button('Load example screenshot', openSample, { size: 'sm' }));
      drop.el.append(extras);
      view.replaceChildren(drop.el);
    }

    pasteCleanup = wireImagePaste(openImage);
    ctx.onCleanup(() => {
      pasteCleanup?.();
      studio?.destroy();
    });

    if (ctx.files?.[0]) openImage(ctx.files[0]);
    else showDropzone();
  },
};

function createStudio(image, baseName, { onNew, onOpenFile }) {
  const design = {
    bgType: 'gradient',
    gradPreset: 'dusk',
    gradStart: '#7c3aed',
    gradEnd: '#06b6d4',
    gradAngle: 135,
    solidColor: '#1d1f24',
    frame: 'macos',
    theme: 'dark',
    address: 'example.com',
    radius: 14,
    paddingPct: 9,
    shadow: 55,
    aspect: 'auto',
    rotate: 0,
    tiltX: 0,
    tiltY: 0,
  };

  const defaults = {
    step: { color: '#171717', ringColor: '#ffffff', textColor: '#ffffff', radius: 18 },
    arrow: { color: '#ff3b30', width: 6 },
    line: { color: '#ff3b30', width: 6 },
    text: { text: 'Callout', font: 'sans', weight: '700', color: '#ffffff', fontSize: 28, align: 'left', italic: false, shadow: true, background: true, outline: false },
    rect: { color: '#ff3b30', strokeColor: '#ff3b30', fillColor: '#ff3b30', fill: false, stroke: true, width: 4, radius: 8 },
    highlight: { color: '#facc15' },
    redact: { color: '#0a0a0a' },
    pixelate: { blockSize: 14 },
  };

  let annotations = [];
  let activeTool = 'design';
  let selectedId = null;
  let seq = 1;
  let dragOp = null;
  let zoomFactor = null;
  let splitCompare = false;
  let splitPct = 0.5;

  const history = [];
  let historyIndex = -1;

  function snapshot() {
    const snap = cloneState({ design, annotations });
    history.splice(historyIndex + 1);
    history.push(snap);
    if (history.length > 40) history.shift();
    historyIndex = history.length - 1;
    syncHistoryButtons();
  }

  function restore(index) {
    if (index < 0 || index >= history.length) return;
    historyIndex = index;
    const snap = cloneState(history[historyIndex]);
    Object.assign(design, snap.design);
    annotations = snap.annotations;
    if (selectedId && !annotations.some((a) => a.id === selectedId)) selectedId = null;
    syncHistoryButtons();
    renderPanel();
    paint();
  }

  // ---------- Composite Pipeline ----------

  function drawFramedMockup() {
    const imgW = image.width;
    const imgH = image.height;
    const dark = design.theme === 'dark';
    const f = design.frame;
    const padX = f === 'phone' ? Math.max(12, Math.round(imgW * 0.03)) : f === 'laptop' ? Math.max(14, Math.round(imgW * 0.035)) : 0;
    const topBarH = f === 'none' ? 0
      : f === 'browser' ? 42
        : f === 'phone' ? Math.max(28, Math.round(imgH * 0.06))
          : f === 'laptop' ? 24
            : 34;
    const bottomPad = f === 'phone' ? Math.max(24, Math.round(imgH * 0.055)) : f === 'laptop' ? 32 : 0;

    const winW = imgW + padX * 2;
    const winH = topBarH + imgH + (f === 'phone' ? bottomPad : 0);
    const laptopBaseExtra = f === 'laptop' ? Math.max(48, Math.round(winW * 0.14)) : 0;
    const outW = winW + laptopBaseExtra;
    const outH = winH + (f === 'laptop' ? bottomPad : 0);

    const frameCanvas = makeCanvas(outW, outH);
    const c = frameCanvas.getContext('2d');
    const winX = Math.round(laptopBaseExtra / 2);
    const winY = 0;

    // Outer frame body
    c.save();
    c.beginPath();
    c.roundRect(winX, winY, winW, winH, design.radius);
    c.clip();

    if (f === 'phone') {
      c.fillStyle = dark ? '#18181b' : '#f4f4f5';
      c.fillRect(winX, winY, winW, winH);
      c.fillStyle = dark ? '#3f3f46' : '#d4d4d8';
      const notchW = Math.min(110, Math.max(48, Math.round(winW * 0.24)));
      c.beginPath();
      c.roundRect(winX + (winW - notchW) / 2, winY + Math.max(8, topBarH / 2 - 4), notchW, 7, 4);
      c.fill();
      const homeW = Math.min(130, Math.max(54, Math.round(winW * 0.28)));
      c.beginPath();
      c.roundRect(winX + (winW - homeW) / 2, winY + winH - Math.max(12, bottomPad / 2), homeW, 4, 2);
      c.fill();
    } else if (f === 'laptop') {
      c.fillStyle = dark ? '#18181b' : '#e4e4e7';
      c.fillRect(winX, winY, winW, winH);
      c.fillStyle = dark ? '#3f3f46' : '#a1a1aa';
      c.beginPath();
      c.arc(winX + winW / 2, winY + topBarH / 2, 3.5, 0, Math.PI * 2);
      c.fill();
    } else if (topBarH > 0) {
      c.fillStyle = dark ? '#27272a' : '#f4f4f5';
      c.fillRect(winX, winY, winW, topBarH);
      c.fillStyle = dark ? '#3f3f46' : '#e4e4e7';
      c.fillRect(winX, winY + topBarH - 1, winW, 1);

      if (f === 'macos' || f === 'browser') {
        ['#ef4444', '#f59e0b', '#22c55e'].forEach((dot, idx) => {
          c.fillStyle = dot;
          c.beginPath();
          c.arc(winX + 18 + idx * 18, winY + topBarH / 2, 5.5, 0, Math.PI * 2);
          c.fill();
        });
      }
      if (f === 'browser') {
        const pillW = Math.min(420, Math.max(120, winW * 0.48));
        const pillX = winX + (winW - pillW) / 2;
        c.fillStyle = dark ? '#18181b' : '#ffffff';
        c.beginPath();
        c.roundRect(pillX, winY + 8, pillW, topBarH - 16, 6);
        c.fill();
        c.fillStyle = dark ? '#a1a1aa' : '#52525b';
        c.font = '12px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText((design.address || 'example.com').slice(0, 56), winX + winW / 2, winY + topBarH / 2);
      } else if (f === 'windows') {
        c.fillStyle = dark ? '#e4e4e7' : '#27272a';
        c.font = '12px sans-serif';
        c.textBaseline = 'middle';
        c.fillText((design.address || 'Window').slice(0, 64), winX + 14, winY + topBarH / 2);
        c.save();
        c.strokeStyle = dark ? '#e4e4e7' : '#27272a';
        c.lineWidth = 1.4;
        const cy = Math.round(winY + topBarH / 2);
        const rx = Math.round(winX + winW - 18);
        // Close X
        c.beginPath();
        c.moveTo(rx - 4, cy - 4); c.lineTo(rx + 4, cy + 4);
        c.moveTo(rx + 4, cy - 4); c.lineTo(rx - 4, cy + 4);
        c.stroke();
        // Maximize square
        c.strokeRect(rx - 28, cy - 4, 8, 8);
        // Minimize bar
        c.beginPath();
        c.moveTo(rx - 52, cy + 1); c.lineTo(rx - 44, cy + 1);
        c.stroke();
        c.restore();
      }
    }

    c.drawImage(image.source, winX + padX, winY + topBarH, imgW, imgH);
    c.restore();

    // Subtle crisp frame bezel
    if (f !== 'none') {
      c.save();
      c.strokeStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(winX + 0.75, winY + 0.75, winW - 1.5, winH - 1.5, design.radius);
      c.stroke();
      c.restore();
    }

    if (f === 'laptop') {
      const baseY = winH;
      c.save();
      c.fillStyle = dark ? '#3f3f46' : '#d4d4d8';
      c.beginPath();
      c.roundRect(0, baseY, outW, bottomPad * 0.55, [2, 2, 12, 12]);
      c.fill();
      c.fillStyle = dark ? '#27272a' : '#a1a1aa';
      c.fillRect(outW * 0.42, baseY, outW * 0.16, 4);
      c.restore();
    }

    return frameCanvas;
  }

  function computeCanvasSize(frameW, frameH) {
    const padPx = Math.round(Math.max(frameW, frameH) * (design.paddingPct / 100));
    const rotRad = (Math.abs(design.rotate) * Math.PI) / 180;
    const rotW = Math.ceil(frameW * Math.cos(rotRad) + frameH * Math.sin(rotRad));
    const rotH = Math.ceil(frameW * Math.sin(rotRad) + frameH * Math.cos(rotRad));
    return fitCanvasAspect(rotW + padPx * 2, rotH + padPx * 2, design.aspect);
  }

  function renderComposite({ includeSelection = false } = {}) {
    const mockup = drawFramedMockup();
    const { width: cw, height: ch } = computeCanvasSize(mockup.width, mockup.height);
    const out = makeCanvas(cw, ch);
    const c = out.getContext('2d', { willReadFrequently: true });

    // Background layer
    if (design.bgType === 'solid') {
      c.fillStyle = design.solidColor;
      c.fillRect(0, 0, cw, ch);
    } else if (design.bgType === 'gradient') {
      const rad = ((design.gradAngle - 90) * Math.PI) / 180;
      const dx = Math.cos(rad) * cw * 0.6;
      const dy = Math.sin(rad) * ch * 0.6;
      const grad = c.createLinearGradient(cw / 2 - dx, ch / 2 - dy, cw / 2 + dx, ch / 2 + dy);
      grad.addColorStop(0, design.gradStart);
      grad.addColorStop(1, design.gradEnd);
      c.fillStyle = grad;
      c.fillRect(0, 0, cw, ch);
    } else if (design.bgType === 'blur') {
      c.save();
      c.filter = 'blur(36px) saturate(1.25)';
      c.drawImage(image.source, -cw * 0.15, -ch * 0.15, cw * 1.3, ch * 1.3);
      c.restore();
      c.fillStyle = 'rgba(10, 10, 10, 0.25)';
      c.fillRect(0, 0, cw, ch);
    }

    // Shadow + perspective framed screenshot
    c.save();
    if (design.shadow > 0) {
      c.shadowColor = `rgba(0, 0, 0, ${(design.shadow / 100) * 0.72})`;
      c.shadowBlur = Math.round(design.shadow * 1.1);
      c.shadowOffsetY = Math.round(design.shadow * 0.38);
    }
    drawPerspectiveCanvas(c, mockup, cw / 2, ch / 2, mockup.width, mockup.height, {
      rotateDeg: design.rotate,
      tiltXDeg: design.tiltX,
      tiltYDeg: design.tiltY,
    });
    c.restore();

    // Annotations
    for (const item of annotations) {
      drawLayer(c, item, { scale: 1 });
    }
    if (dragOp?.draft) {
      drawLayer(c, dragOp.draft, { scale: 1 });
    }

    // Selection frame + interactive resize handles on live preview only
    if (includeSelection && selectedId) {
      const sel = annotations.find((a) => a.id === selectedId);
      if (sel && !sel.hidden) drawSelectionHandles(c, sel, 1);
    }

    if (includeSelection && splitCompare) {
      const sx = Math.round(out.width * splitPct);
      const origCanvas = makeCanvas(out.width, out.height);
      const oc = origCanvas.getContext('2d');
      oc.fillStyle = '#0a0a0a';
      oc.fillRect(0, 0, out.width, out.height);
      const sc = Math.min((out.width * 0.9) / image.width, (out.height * 0.9) / image.height);
      const dw = image.width * sc;
      const dh = image.height * sc;
      oc.drawImage(image.source, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);
      c.save();
      c.beginPath();
      c.rect(0, 0, sx, out.height);
      c.clip();
      c.drawImage(origCanvas, 0, 0);
      c.restore();
    }

    return out;
  }

  // ---------- DOM & Controls ----------

  const previewCanvas = el('canvas', { 'aria-label': 'Screenshot preview canvas' });
  const splitLine = el('div', { class: 'studio-split__line' }, el('span', { class: 'studio-split__handle' }, '<>'));
  const splitBefore = el('span', { class: 'studio-split__tag', style: { left: '8px' } }, 'Before');
  const splitAfter = el('span', { class: 'studio-split__tag', style: { right: '8px' } }, 'After');
  const splitOverlay = el('div', { class: 'studio__overlay', hidden: true, style: { cursor: 'ew-resize' } }, splitLine, splitBefore, splitAfter);
  const frameBox = el('div', { class: 'studio__frame' }, previewCanvas, splitOverlay);
  const viewport = el('div', { class: 'studio__viewport' }, frameBox);
  const zoomBar = buildZoomBar({
    onZoomOut: () => { zoomFactor = clamp((zoomFactor || 1) / 1.25, 0.25, 3); paint(); },
    onPreset: (f) => { zoomFactor = f; paint(); },
    onZoomIn: () => { zoomFactor = clamp((zoomFactor || 1) * 1.25, 0.25, 3); paint(); },
    onFit: () => { zoomFactor = null; paint(); },
  });
  const stage = el('div', { class: 'studio__stage' }, viewport, zoomBar.el);
  const panel = el('aside', { class: 'studio__panel', 'aria-label': 'Screenshot studio inspector' });
  const dimFoot = el('span', { class: 'studio__foot-status' });

  const undoBtn = button('Undo', () => restore(historyIndex - 1), { size: 'sm', icon: 'undo' });
  const redoBtn = button('Redo', () => restore(historyIndex + 1), { size: 'sm', icon: 'redo' });
  const splitBtn = button('Compare', () => {
    splitCompare = !splitCompare;
    splitBtn.setAttribute('aria-pressed', String(splitCompare));
    splitBtn.classList.toggle('is-active', splitCompare);
    paint();
  }, { size: 'sm', icon: 'split' });
  splitBtn.setAttribute('aria-pressed', 'false');
  const newBtn = button('New', () => onNew(), { size: 'sm', icon: 'folder' });
  const openAnotherBtn = button('Open image', () => pickFiles({ accept: 'image/*' }).then(([f]) => f && onOpenFile(f)), { size: 'sm', icon: 'upload' });
  const sendBtn = button('Send to tool', async () => {
    const full = renderComposite();
    const blob = await encodeCanvas(full, { format: 'png', quality: 0.92 });
    const { openSendFilesDialog } = await import('../app/chain.js');
    openSendFilesDialog([new File([blob], `${baseName}-studio.png`, { type: 'image/png' })]);
  }, { size: 'sm', icon: 'arrowRight' });
  const exportBtn = button('Export', () => openStudioExportDialog({
    renderFullCanvas: () => renderComposite(),
    baseName: `${baseName}-studio`,
  }), { size: 'sm', variant: 'primary', icon: 'download' });

  const railButtons = new Map();
  const rail = el('div', { class: 'studio__rail', role: 'toolbar', 'aria-label': 'Screenshot tools' },
    TOOLS.map((t) => {
      const btn = el('button', {
        type: 'button',
        class: `studio__tool${t.id === activeTool ? ' is-active' : ''}`,
        'aria-label': t.label,
        title: t.label,
        'aria-pressed': String(t.id === activeTool),
        onClick: () => setTool(t.id),
      }, icon(t.icon, 18));
      railButtons.set(t.id, btn);
      return btn;
    }));

  function syncHistoryButtons() {
    undoBtn.disabled = historyIndex <= 0;
    redoBtn.disabled = historyIndex >= history.length - 1;
  }

  function setTool(next) {
    activeTool = next;
    for (const [id, btn] of railButtons) {
      const on = id === next;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    if (next !== 'select') selectedId = null;
    renderPanel();
    paint();
  }

  function paint() {
    const rendered = renderComposite({ includeSelection: true });
    previewCanvas.width = rendered.width;
    previewCanvas.height = rendered.height;
    previewCanvas.getContext('2d').drawImage(rendered, 0, 0);

    const maxW = Math.max(200, viewport.clientWidth - 32);
    const maxH = Math.max(200, Math.min(540, window.innerHeight * 0.62));
    const fitScale = Math.min(1, maxW / rendered.width, maxH / rendered.height);
    const scale = zoomFactor ?? fitScale;
    previewCanvas.style.width = `${Math.max(1, Math.round(rendered.width * scale))}px`;
    previewCanvas.style.height = `${Math.max(1, Math.round(rendered.height * scale))}px`;

    splitOverlay.hidden = !splitCompare;
    splitLine.style.left = `${Math.round(splitPct * 1000) / 10}%`;
    zoomBar.setLabel(`${Math.round(scale * 100)}%`);
    dimFoot.textContent = `${image.width} × ${image.height} screenshot -> ${rendered.width} × ${rendered.height} output`;
  }

  // ---------- Inspector Panels ----------

  function renderPanel() {
    panel.replaceChildren();
    if (activeTool === 'design') {
      renderDesignPanel();
      return;
    }

    const sel = selectedId ? annotations.find((a) => a.id === selectedId) : null;
    const styleTarget = sel || defaults[activeTool] || null;
    const isEditing = Boolean(sel);

    if (sel?.type === 'text' || activeTool === 'text') {
      const target = sel?.type === 'text' ? sel : defaults.text;
      const textVal = textInput(target.text || 'Callout', {
        'aria-label': 'Annotation text',
        onInput: () => {
          target.text = textVal.value || ' ';
          paint();
        },
        onChange: () => snapshot(),
      });
      const controls = buildTextControls(target, (patch) => {
        Object.assign(target, patch);
        paint();
        snapshot();
      });
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, isEditing ? 'Selected text' : 'New text')),
        field('Text', textVal),
        controls));
    } else if (sel?.type === 'rect' || activeTool === 'rect') {
      const target = sel?.type === 'rect' ? sel : defaults.rect;
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, isEditing ? 'Selected box' : 'New shape')),
        buildShapeControls(target, (patch) => {
          Object.assign(target, patch);
          paint();
          snapshot();
        })));
    } else if (sel?.type === 'arrow' || activeTool === 'arrow') {
      const target = sel?.type === 'arrow' ? sel : defaults.arrow;
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, isEditing ? 'Selected arrow' : 'New arrow')),
        buildLineControls(target, (patch) => {
          Object.assign(target, patch);
          paint();
          snapshot();
        })));
    } else if (sel?.type === 'step' || activeTool === 'step') {
      const target = sel?.type === 'step' ? sel : defaults.step;
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, isEditing ? 'Selected step' : 'Step badge')),
        buildStepControls(target, (patch) => {
          Object.assign(target, patch);
          paint();
          snapshot();
        })));
    } else if (styleTarget && (activeTool === 'highlight' || sel?.type === 'highlight')) {
      const target = sel?.type === 'highlight' ? sel : defaults.highlight;
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Highlight color')),
        colorInput(target.color, ({ text, valid }) => {
          if (valid) { target.color = text; paint(); snapshot(); }
        }).el));
    }

    const listSec = el('section', { class: 'studio__section' });
    renderLayerList(listSec, annotations, {
      selectedId,
      titlePrefix: 'Annotations',
      emptyText: 'Choose a tool, then drag on the screenshot. Redact and pixelate permanently hide content in the exported image.',
      onSelect: (id) => { selectedId = id; renderPanel(); paint(); },
      onToggleVis: (id) => {
        const item = annotations.find((a) => a.id === id);
        if (item) { item.hidden = !item.hidden; snapshot(); renderPanel(); paint(); }
      },
      onMove: (id, delta) => {
        const idx = annotations.findIndex((a) => a.id === id);
        const next = idx + delta;
        if (idx < 0 || next < 0 || next >= annotations.length) return;
        const [item] = annotations.splice(idx, 1);
        annotations.splice(next, 0, item);
        snapshot();
        renderPanel();
        paint();
      },
      onDelete: (id) => {
        annotations = annotations.filter((a) => a.id !== id);
        if (selectedId === id) selectedId = null;
        snapshot();
        renderPanel();
        paint();
      },
    });
    panel.append(listSec);
  }

  const presetMgr = buildPresetManager({
    storageKey: 'getthetools:ss-presets',
    title: 'Design presets',
    readCurrent: () => cloneState(design),
    applyPreset: (saved) => {
      Object.assign(design, saved);
      snapshot();
      renderPanel();
      paint();
    },
  });

  function renderDesignPanel() {
    // Background section
    const bgTypeSeg = segmented('ss-bg-type', [
      ['gradient', 'Gradient'],
      ['solid', 'Solid'],
      ['blur', 'Blur'],
      ['none', 'None'],
    ], design.bgType, (v) => {
      design.bgType = v;
      snapshot();
      renderDesignPanelOnlyBgSub();
      paint();
    });

    const bgSub = el('div', { class: 'stack' });
    function renderDesignPanelOnlyBgSub() {
      bgSub.replaceChildren();
      if (design.bgType === 'gradient') {
        const swatches = el('div', { class: 'studio__swatches' },
          GRADIENT_PRESETS.map((p) => el('button', {
            type: 'button',
            class: `studio__swatch${design.gradPreset === p.id ? ' is-active' : ''}`,
            style: { background: `linear-gradient(${p.angle}deg, ${p.start}, ${p.end})` },
            'aria-label': `${p.label} gradient`,
            title: `${p.label} gradient`,
            onClick: () => {
              design.gradPreset = p.id;
              design.gradStart = p.start;
              design.gradEnd = p.end;
              design.gradAngle = p.angle;
              snapshot();
              renderDesignPanelOnlyBgSub();
              paint();
            },
          })));
        const startPick = colorInput(design.gradStart, ({ text, valid }) => {
          if (valid) { design.gradPreset = ''; design.gradStart = text; paint(); }
        });
        const endPick = colorInput(design.gradEnd, ({ text, valid }) => {
          if (valid) { design.gradPreset = ''; design.gradEnd = text; paint(); }
        });
        [startPick.el, endPick.el].forEach((node) => node.querySelectorAll('input').forEach((inp) => inp.addEventListener('change', snapshot)));
        const angleSl = slider({
          label: 'Angle',
          min: 0,
          max: 360,
          step: 1,
          value: design.gradAngle,
          format: (v) => `${v}°`,
          onInput: (v) => { design.gradAngle = v; paint(); },
        });
        angleSl.querySelector('input').addEventListener('change', snapshot);
        bgSub.append(swatches, field('Start color', startPick.el), field('End color', endPick.el), angleSl);
      } else if (design.bgType === 'solid') {
        const swatches = el('div', { class: 'studio__swatches' },
          SOLID_PRESETS.map((hex) => el('button', {
            type: 'button',
            class: `studio__swatch${design.solidColor.toLowerCase() === hex ? ' is-active' : ''}`,
            style: { background: hex },
            'aria-label': `Solid color ${hex}`,
            title: hex,
            onClick: () => {
              design.solidColor = hex;
              snapshot();
              renderDesignPanelOnlyBgSub();
              paint();
            },
          })));
        const solidPick = colorInput(design.solidColor, ({ text, valid }) => {
          if (valid) { design.solidColor = text; paint(); }
        });
        solidPick.el.querySelectorAll('input').forEach((inp) => inp.addEventListener('change', snapshot));
        bgSub.append(swatches, field('Background color', solidPick.el));
      }
    }
    renderDesignPanelOnlyBgSub();

    // Frame section
    const addrInput = textInput(design.address, {
      'aria-label': 'Address bar or window title',
      onInput: () => { design.address = addrInput.value; paint(); },
      onChange: snapshot,
    });
    const addrWrap = field('Address / title', addrInput);
    const themeWrap = el('div');
    const radiusSl = slider({
      label: 'Corner radius',
      min: 0,
      max: 40,
      step: 1,
      value: design.radius,
      format: (v) => `${v}px`,
      onInput: (v) => { design.radius = v; paint(); },
    });
    radiusSl.querySelector('input').addEventListener('change', snapshot);

    const frameSeg = segmented('ss-frame', [
      ['none', 'None'],
      ['macos', 'macOS'],
      ['windows', 'Windows'],
      ['browser', 'Browser'],
      ['phone', 'Phone'],
      ['laptop', 'Laptop'],
    ], design.frame, (v) => {
      design.frame = v;
      syncFrameFields();
      snapshot();
      paint();
    });

    themeWrap.append(field('Frame theme', segmented('ss-frame-theme', [
      ['dark', 'Dark'],
      ['light', 'Light'],
    ], design.theme, (v) => {
      design.theme = v;
      snapshot();
      paint();
    })));

    function syncFrameFields() {
      themeWrap.hidden = design.frame === 'none';
      addrWrap.hidden = design.frame !== 'browser' && design.frame !== 'windows';
    }
    syncFrameFields();

    // Layout section
    const padSl = slider({
      label: 'Padding',
      min: 0,
      max: 30,
      step: 1,
      value: design.paddingPct,
      format: (v) => `${v}%`,
      onInput: (v) => { design.paddingPct = v; paint(); },
    });
    padSl.querySelector('input').addEventListener('change', snapshot);
    const shadSl = slider({
      label: 'Shadow',
      min: 0,
      max: 100,
      step: 1,
      value: design.shadow,
      format: (v) => `${v}`,
      onInput: (v) => { design.shadow = v; paint(); },
    });
    shadSl.querySelector('input').addEventListener('change', snapshot);
    const aspectSeg = segmented('ss-aspect', ASPECT_RATIOS.map((a) => [a.id, a.label]), design.aspect, (v) => {
      design.aspect = v;
      snapshot();
      paint();
    });

    // Perspective section
    const rotSl = slider({
      label: 'Rotate',
      min: -20,
      max: 20,
      step: 0.5,
      value: design.rotate,
      format: (v) => `${v}°`,
      onInput: (v) => { design.rotate = v; paint(); },
    });
    const tiltXSl = slider({
      label: 'Tilt vertical',
      min: -35,
      max: 35,
      step: 1,
      value: design.tiltX,
      format: (v) => `${v}°`,
      onInput: (v) => { design.tiltX = v; paint(); },
    });
    const tiltYSl = slider({
      label: 'Tilt horizontal',
      min: -35,
      max: 35,
      step: 1,
      value: design.tiltY,
      format: (v) => `${v}°`,
      onInput: (v) => { design.tiltY = v; paint(); },
    });
    [rotSl, tiltXSl, tiltYSl].forEach((s) => s.querySelector('input').addEventListener('change', snapshot));

    const resetPersp = button('Reset', () => {
      design.rotate = 0;
      design.tiltX = 0;
      design.tiltY = 0;
      snapshot();
      renderPanel();
      paint();
    }, { size: 'sm' });

    panel.append(
      el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Background')),
        bgTypeSeg,
        bgSub),
      el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Frame')),
        frameSeg,
        themeWrap,
        addrWrap,
        radiusSl),
      el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Layout')),
        padSl,
        shadSl,
        field('Canvas aspect', aspectSeg)),
      el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Perspective'), resetPersp),
        rotSl,
        tiltXSl,
        tiltYSl),
      presetMgr.el,
    );
    presetMgr.refresh();
  }

  // ---------- Canvas Pointer Interaction ----------

  function canvasCoords(event) {
    const rect = previewCanvas.getBoundingClientRect();
    const sx = previewCanvas.width / Math.max(1, rect.width);
    const sy = previewCanvas.height / Math.max(1, rect.height);
    return {
      x: clamp((event.clientX - rect.left) * sx, 0, previewCanvas.width),
      y: clamp((event.clientY - rect.top) * sy, 0, previewCanvas.height),
    };
  }

  previewCanvas.addEventListener('pointerdown', (event) => {
    if (activeTool === 'design' || splitCompare) return;
    event.preventDefault();
    previewCanvas.setPointerCapture(event.pointerId);
    const pt = canvasCoords(event);

    const sel = selectedId ? annotations.find((a) => a.id === selectedId) : null;
    if (sel) {
      const handleId = hitTestHandle(sel, pt.x, pt.y, 16);
      if (handleId) {
        dragOp = { mode: 'resize', id: sel.id, handleId, orig: cloneState(sel), moved: false };
        return;
      }
    }

    if (activeTool === 'select') {
      const hit = [...annotations].reverse().find((item) => hitTestLayer(item, pt.x, pt.y));
      selectedId = hit ? hit.id : null;
      if (hit) {
        dragOp = { mode: 'move', id: hit.id, startX: pt.x, startY: pt.y, orig: cloneState(hit), moved: false };
      }
      renderPanel();
      paint();
      return;
    }

    if (activeTool === 'step') {
      const maxNum = annotations.reduce((m, a) => (a.type === 'step' ? Math.max(m, a.stepNum || 0) : m), 0);
      const item = { id: `a${seq += 1}`, type: 'step', x: pt.x, y: pt.y, ...cloneState(defaults.step), stepNum: maxNum + 1 };
      annotations.push(item);
      selectedId = item.id;
      snapshot();
      renderPanel();
      paint();
      return;
    }

    if (activeTool === 'text') {
      const item = { id: `a${seq += 1}`, type: 'text', x: pt.x, y: pt.y, ...cloneState(defaults.text) };
      annotations.push(item);
      selectedId = item.id;
      snapshot();
      renderPanel();
      paint();
      return;
    }

    if (activeTool === 'arrow') {
      dragOp = { mode: 'draw', draft: { id: `a${seq += 1}`, type: 'arrow', x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, ...cloneState(defaults.arrow) } };
      return;
    }

    if (activeTool === 'rect' || activeTool === 'highlight' || activeTool === 'redact' || activeTool === 'pixelate') {
      dragOp = {
        mode: 'draw',
        startX: pt.x,
        startY: pt.y,
        draft: { id: `a${seq += 1}`, type: activeTool, x: pt.x, y: pt.y, w: 0, h: 0, ...cloneState(defaults[activeTool] || {}) },
      };
    }
  });

  previewCanvas.addEventListener('pointermove', (event) => {
    if (!dragOp) return;
    const pt = canvasCoords(event);
    if (dragOp.mode === 'resize') {
      dragOp.moved = true;
      const idx = annotations.findIndex((a) => a.id === dragOp.id);
      if (idx >= 0) annotations[idx] = resizeLayerByHandle(annotations[idx], dragOp.handleId, pt.x, pt.y);
      paint();
      return;
    }
    if (dragOp.mode === 'move') {
      const dx = pt.x - dragOp.startX;
      const dy = pt.y - dragOp.startY;
      if (Math.hypot(dx, dy) > 1) dragOp.moved = true;
      const idx = annotations.findIndex((a) => a.id === dragOp.id);
      if (idx >= 0) annotations[idx] = translateLayer(dragOp.orig, dx, dy);
      paint();
      return;
    }

    if (dragOp.draft.type === 'arrow') {
      dragOp.draft.x2 = pt.x;
      dragOp.draft.y2 = pt.y;
    } else {
      const box = normalizeBox(dragOp.startX, dragOp.startY, pt.x, pt.y);
      dragOp.draft.x = box.x;
      dragOp.draft.y = box.y;
      dragOp.draft.w = box.w;
      dragOp.draft.h = box.h;
    }
    paint();
  });

  const finishPointer = () => {
    if (!dragOp) return;
    if (dragOp.mode === 'move' || dragOp.mode === 'resize') {
      if (dragOp.moved) {
        snapshot();
        renderPanel();
      }
    } else if (dragOp.mode === 'draw') {
      const d = dragOp.draft;
      const bigEnough = d.type === 'arrow'
        ? Math.hypot(d.x2 - d.x1, d.y2 - d.y1) >= 8
        : d.w >= 8 && d.h >= 8;
      if (bigEnough) {
        annotations.push(d);
        selectedId = d.id;
        snapshot();
        renderPanel();
      }
    }
    dragOp = null;
    paint();
  };

  previewCanvas.addEventListener('pointerup', finishPointer);
  previewCanvas.addEventListener('pointercancel', finishPointer);

  let draggingSplit = false;
  const moveSplit = (e) => {
    const r = frameBox.getBoundingClientRect();
    splitPct = clamp((e.clientX - r.left) / Math.max(1, r.width), 0.04, 0.96);
    paint();
  };
  splitOverlay.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    splitOverlay.setPointerCapture(e.pointerId);
    draggingSplit = true;
    moveSplit(e);
  });
  splitOverlay.addEventListener('pointermove', (e) => { if (draggingSplit) moveSplit(e); });
  splitOverlay.addEventListener('pointerup', () => { draggingSplit = false; });
  splitOverlay.addEventListener('pointercancel', () => { draggingSplit = false; });

  const shell = el('div', { class: 'studio' },
    el('div', { class: 'studio__bar' },
      el('span', { class: 'studio__bar-title' }, `${baseName}`),
      undoBtn, redoBtn, splitBtn, newBtn, openAnotherBtn, sendBtn, exportBtn),
    el('div', { class: 'studio__workspace' }, rail, stage, panel),
    el('div', { class: 'studio__foot' },
      dimFoot,
      el('span', null, 'Runs in this browser · nothing uploaded')));

  const onKeyDown = (event) => {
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
      annotations = annotations.filter((a) => a.id !== selectedId);
      selectedId = null;
      snapshot();
      renderPanel();
      paint();
    }
  };
  document.addEventListener('keydown', onKeyDown);

  const ro = new ResizeObserver(() => paint());
  ro.observe(viewport);

  snapshot();
  renderPanel();
  paint();

  return {
    el: shell,
    destroy() {
      ro.disconnect();
      document.removeEventListener('keydown', onKeyDown);
      presetMgr.cleanup();
      image.close?.();
    },
  };
}
