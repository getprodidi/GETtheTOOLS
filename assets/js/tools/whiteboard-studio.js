import { el } from '../lib/dom.js';
import { clamp, escapeHtml as esc } from '../lib/format.js';
import { encodeCanvas, makeCanvas } from '../lib/imaging.js';
import {
  getLayerBounds, hitTestHandle, hitTestLayer, normalizeBox,
  resizeLayerByHandle, translateLayer,
} from '../lib/studio-core.js';
import {
  FONT_FAMILIES, buildLineControls, buildShapeControls, buildTextControls,
  buildZoomBar, drawLayer, drawSelectionHandles, openStudioExportDialog, renderLayerList,
} from '../lib/studio-ui.js';
import { button, checkbox, colorInput, downloadText, field, icon, slider, stack, textInput, toast } from '../ui.js';

const STORAGE_KEY = 'getthetools:whiteboard-v1';
const NOTE_SWATCHES = ['#fef08a', '#bbf7d0', '#bae6fd', '#fecdd3', '#e5e7eb'];

const RAIL_TOOLS = [
  { id: 'select', label: 'Select & move', icon: 'cursor' },
  { id: 'pan', label: 'Pan board', icon: 'move' },
  { id: 'note', label: 'Sticky note', icon: 'stickyNote' },
  { id: 'rect', label: 'Box node', icon: 'square' },
  { id: 'diamond', label: 'Decision diamond', icon: 'diamond' },
  { id: 'ellipse', label: 'Circle / oval', icon: 'circle' },
  { id: 'arrow', label: 'Connector arrow', icon: 'arrowUpRight' },
  { id: 'line', label: 'Line', icon: 'minus' },
  { id: 'text', label: 'Text label', icon: 'type' },
  { id: 'brush', label: 'Freehand pen', icon: 'pen' },
  { id: 'eraser', label: 'Eraser', icon: 'eraser' },
];

function starterLayers() {
  return [
    { id: 'w1', type: 'rect', x: 80, y: 120, w: 180, h: 76, radius: 10, fill: true, stroke: true, color: '#262626', fillColor: '#171717', strokeColor: '#a3a3a3', width: 2, label: 'Drop input files', fontSize: 15, textColor: '#ffffff' },
    { id: 'w2', type: 'arrow', x1: 266, y1: 158, x2: 356, y2: 158, color: '#fafafa', width: 3 },
    { id: 'w3', type: 'diamond', x: 364, y: 104, w: 168, h: 108, fill: true, stroke: true, color: '#0284c7', fillColor: '#0c4a6e', strokeColor: '#38bdf8', width: 2, label: 'Run locally', fontSize: 14, textColor: '#ffffff' },
    { id: 'w4', type: 'arrow', x1: 538, y1: 158, x2: 628, y2: 158, color: '#34d399', width: 3 },
    { id: 'w5', type: 'note', x: 636, y: 106, w: 196, h: 120, color: '#fef08a', fillColor: '#fef08a', strokeColor: '#ca8a04', textColor: '#171717', width: 1.5, stroke: true, label: 'Export PNG or SVG directly', fontSize: 15 },
    { id: 'w6', type: 'text', x: 80, y: 54, text: 'GETtheTOOLS Diagram Sketch', font: 'sans', weight: '700', color: '#e5e5e5', fontSize: 22, align: 'left', italic: false, shadow: false, background: false, outline: false },
  ];
}

const clone = (v) => JSON.parse(JSON.stringify(v));

function boardToSvg(layers, bg, width = 1280, height = 800) {
  const nodes = layers.filter((l) => !l.hidden).map((l) => {
    if (l.type === 'rect' || l.type === 'note' || l.type === 'ellipse' || l.type === 'diamond') {
      const stroke = l.stroke === false ? 'none' : esc(l.strokeColor || l.color || '#ffffff');
      const fill = l.fill || l.type === 'note' ? esc(l.fillColor || l.color || '#fef08a') : 'none';
      const sw = Math.max(1, l.width || 2);
      let shape = '';
      if (l.type === 'ellipse') {
        shape = `<ellipse cx="${l.x + l.w / 2}" cy="${l.y + l.h / 2}" rx="${l.w / 2}" ry="${l.h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
      } else if (l.type === 'diamond') {
        const pts = `${l.x + l.w / 2},${l.y} ${l.x + l.w},${l.y + l.h / 2} ${l.x + l.w / 2},${l.y + l.h} ${l.x},${l.y + l.h / 2}`;
        shape = `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
      } else {
        shape = `<rect x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" rx="${l.radius || 0}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
      }
      const lbl = l.label
        ? `<text x="${l.x + l.w / 2}" y="${l.y + l.h / 2}" text-anchor="middle" dominant-baseline="middle" fill="${esc(l.textColor || (l.type === 'note' ? '#171717' : '#ffffff'))}" font-family="sans-serif" font-size="${l.fontSize || 15}" font-weight="600">${esc(l.label)}</text>`
        : '';
      return shape + lbl;
    }
    if (l.type === 'arrow' || l.type === 'line') {
      const stroke = esc(l.color || '#ffffff');
      const sw = Math.max(1.5, l.width || 3);
      let head = '';
      if (l.type === 'arrow') {
        const ang = Math.atan2(l.y2 - l.y1, l.x2 - l.x1);
        const hl = Math.max(10, sw * 2.8);
        const p1 = `${(l.x2 - hl * Math.cos(ang - Math.PI / 6.5)).toFixed(1)},${(l.y2 - hl * Math.sin(ang - Math.PI / 6.5)).toFixed(1)}`;
        const p2 = `${(l.x2 - hl * Math.cos(ang + Math.PI / 6.5)).toFixed(1)},${(l.y2 - hl * Math.sin(ang + Math.PI / 6.5)).toFixed(1)}`;
        head = `<polygon points="${l.x2},${l.y2} ${p1} ${p2}" fill="${stroke}"/>`;
      }
      return `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/>${head}`;
    }
    if (l.type === 'text') {
      return `<text x="${l.x}" y="${l.y + (l.fontSize || 24)}" fill="${esc(l.color || '#ffffff')}" font-family="sans-serif" font-size="${l.fontSize || 24}" font-weight="${l.weight || 700}">${esc(l.text || '')}</text>`;
    }
    if (l.type === 'brush' && l.points?.length) {
      const d = l.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${Math.round(p.x)} ${Math.round(p.y)}`).join(' ');
      return `<path d="${d}" fill="none" stroke="${esc(l.color || '#fafafa')}" stroke-width="${Math.max(1, l.width || 3)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    return '';
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${esc(bg)}"/>${nodes}</svg>`;
}

export default {
  mount(root, ctx) {
    const BOARD_W = 1280;
    const BOARD_H = 800;

    let layers = (() => {
      try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        if (Array.isArray(raw) && raw.length) return raw;
      } catch {
        // Ignore corrupt local state
      }
      return starterLayers();
    })();

    const defaults = {
      note: { color: '#fef08a', fillColor: '#fef08a', strokeColor: '#ca8a04', textColor: '#171717', width: 1.5, fill: true, stroke: true, label: 'Note', fontSize: 15 },
      rect: { color: '#38bdf8', fillColor: '#171717', strokeColor: '#e5e5e5', textColor: '#ffffff', width: 2, radius: 10, fill: true, stroke: true, dashed: false, label: 'Step', fontSize: 15 },
      diamond: { color: '#38bdf8', fillColor: '#0c4a6e', strokeColor: '#38bdf8', textColor: '#ffffff', width: 2, fill: true, stroke: true, dashed: false, label: 'Check', fontSize: 14 },
      ellipse: { color: '#a78bfa', fillColor: '#1e1b4b', strokeColor: '#a78bfa', textColor: '#ffffff', width: 2, fill: true, stroke: true, dashed: false, label: 'Node', fontSize: 15 },
      arrow: { color: '#fafafa', width: 4 },
      line: { color: '#a3a3a3', width: 4 },
      text: { text: 'Heading', font: 'sans', weight: '700', color: '#fafafa', fontSize: 24, align: 'left', italic: false, shadow: false, background: false, outline: false },
      brush: { color: '#facc15', width: 4 },
    };

    let activeTool = 'select';
    let selectedId = null;
    let seq = 100;
    let dragOp = null;
    let showGrid = true;
    let boardBg = '#111111';
    let zoomFactor = null;
    let spacePan = false;

    const history = [];
    let historyIndex = -1;
    function saveLocal() {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(layers)); } catch { /* ignore */ }
    }
    function snapshot() {
      history.splice(historyIndex + 1);
      history.push(clone(layers));
      if (history.length > 40) history.shift();
      historyIndex = history.length - 1;
      saveLocal();
      syncBar();
    }
    function restore(idx) {
      if (idx < 0 || idx >= history.length) return;
      historyIndex = idx;
      layers = clone(history[idx]);
      if (selectedId && !layers.some((l) => l.id === selectedId)) selectedId = null;
      saveLocal();
      syncBar();
      renderPanel();
      paint();
    }

    const previewCanvas = el('canvas', { 'aria-label': 'Whiteboard canvas' });
    const frameBox = el('div', { class: 'studio__frame' }, previewCanvas);
    const viewport = el('div', { class: 'studio__viewport' }, frameBox);
    const zoomBar = buildZoomBar({
      onZoomOut: () => { zoomFactor = clamp((zoomFactor || 1) / 1.25, 0.35, 2.5); paint(); },
      onPreset: (f) => { zoomFactor = f; paint(); },
      onZoomIn: () => { zoomFactor = clamp((zoomFactor || 1) * 1.25, 0.35, 2.5); paint(); },
      onFit: () => { zoomFactor = null; paint(); },
    });
    const stage = el('div', { class: 'studio__stage studio__stage--dots' }, viewport, zoomBar.el);
    const panel = el('aside', { class: 'studio__panel', 'aria-label': 'Whiteboard inspector' });
    const dimFoot = el('span', { class: 'studio__foot-status' });

    const undoBtn = button('Undo', () => restore(historyIndex - 1), { size: 'sm', icon: 'undo' });
    const redoBtn = button('Redo', () => restore(historyIndex + 1), { size: 'sm', icon: 'redo' });

    function syncBar() {
      undoBtn.disabled = historyIndex <= 0;
      redoBtn.disabled = historyIndex >= history.length - 1;
    }

    function renderComposite({ includeSelection = false, includeGrid = false } = {}) {
      const out = makeCanvas(BOARD_W, BOARD_H);
      const c = out.getContext('2d');
      c.fillStyle = boardBg;
      c.fillRect(0, 0, BOARD_W, BOARD_H);

      if (includeGrid) {
        c.fillStyle = boardBg === '#f8fafc' ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.14)';
        for (let y = 20; y < BOARD_H; y += 24) {
          for (let x = 20; x < BOARD_W; x += 24) {
            c.fillRect(x, y, 1.5, 1.5);
          }
        }
      }

      for (const layer of layers) drawLayer(c, layer, { scale: 1 });
      if (dragOp?.draft) drawLayer(c, dragOp.draft, { scale: 1 });

      if (includeSelection && selectedId) {
        const sel = layers.find((l) => l.id === selectedId);
        if (sel && !sel.hidden) drawSelectionHandles(c, sel, 1);
      }
      return out;
    }

    function paint() {
      const rendered = renderComposite({ includeSelection: true, includeGrid: showGrid });
      previewCanvas.width = rendered.width;
      previewCanvas.height = rendered.height;
      previewCanvas.getContext('2d').drawImage(rendered, 0, 0);

      const maxW = Math.max(200, viewport.clientWidth - 28);
      const maxH = Math.max(200, Math.min(540, window.innerHeight * 0.62));
      const fitScale = Math.min(1, maxW / BOARD_W, maxH / BOARD_H);
      const scale = zoomFactor ?? fitScale;
      previewCanvas.style.width = `${Math.max(1, Math.round(BOARD_W * scale))}px`;
      previewCanvas.style.height = `${Math.max(1, Math.round(BOARD_H * scale))}px`;

      zoomBar.setLabel(`${Math.round(scale * 100)}%`);
      dimFoot.textContent = `${BOARD_W} x ${BOARD_H} canvas · ${layers.length} objects · autosaved locally`;
    }

    const railButtons = new Map();
    const rail = el('div', { class: 'studio__rail', role: 'toolbar', 'aria-label': 'Whiteboard tools' },
      RAIL_TOOLS.map((t) => {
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

    function setTool(next) {
      activeTool = next;
      for (const [id, btn] of railButtons) {
        const on = id === next;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', String(on));
      }
      previewCanvas.style.cursor = next === 'pan' ? 'grab' : next === 'select' ? 'default' : 'crosshair';
      if (next !== 'select') selectedId = null;
      renderPanel();
      paint();
    }

    function renderPanel() {
      panel.replaceChildren();
      const sel = selectedId ? layers.find((l) => l.id === selectedId) : null;
      const targetType = sel?.type || activeTool;

      if (targetType === 'note' || targetType === 'rect' || targetType === 'diamond' || targetType === 'ellipse') {
        const target = sel || defaults[targetType];
        const lblIn = textInput(target.label || '', {
          placeholder: 'Label inside node',
          'aria-label': 'Node label',
          onInput: () => { target.label = lblIn.value; paint(); },
          onChange: () => snapshot(),
        });
        const swatches = targetType === 'note'
          ? el('div', { class: 'studio__swatches' }, NOTE_SWATCHES.map((hex) => el('button', {
            type: 'button',
            class: `studio__swatch${(target.fillColor || target.color) === hex ? ' is-active' : ''}`,
            style: { background: hex },
            'aria-label': `Note color ${hex}`,
            onClick: () => { target.color = hex; target.fillColor = hex; snapshot(); renderPanel(); paint(); },
          })))
          : null;
        const txtColPick = colorInput(target.textColor || (targetType === 'note' ? '#171717' : '#ffffff'), ({ text, valid }) => {
          if (valid) { target.textColor = text; paint(); snapshot(); }
        });
        const dashChk = targetType !== 'note'
          ? checkbox('Dashed stroke', Boolean(target.dashed), (on) => { target.dashed = on; paint(); snapshot(); })
          : null;

        panel.append(el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, sel ? 'Selected node' : 'Node defaults')),
          field('Label text', lblIn),
          swatches,
          field('Label color', txtColPick.el),
          dashChk,
          targetType !== 'note' && buildShapeControls(target, (patch) => {
            Object.assign(target, patch);
            paint();
            snapshot();
          })));
      } else if (targetType === 'arrow' || targetType === 'line') {
        const target = sel || defaults[targetType];
        panel.append(el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, sel ? 'Selected connector' : 'Connector style')),
          buildLineControls(target, (patch) => { Object.assign(target, patch); paint(); snapshot(); })));
      } else if (targetType === 'text') {
        const target = sel || defaults.text;
        const txtIn = textInput(target.text || 'Label', {
          'aria-label': 'Text content',
          onInput: () => { target.text = txtIn.value || ' '; paint(); },
          onChange: () => snapshot(),
        });
        panel.append(el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, sel ? 'Selected text' : 'Text defaults')),
          field('Text', txtIn),
          buildTextControls(target, (patch) => { Object.assign(target, patch); paint(); snapshot(); })));
      } else if (targetType === 'brush' || targetType === 'eraser') {
        const col = colorInput(defaults.brush.color, ({ text, valid }) => { if (valid) defaults.brush.color = text; });
        const sz = slider({ label: targetType === 'eraser' ? 'Eraser size' : 'Pen width', min: 2, max: 32, step: 1, value: defaults.brush.width, format: (v) => `${v}px`, onInput: (v) => { defaults.brush.width = v; } });
        panel.append(el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, targetType === 'eraser' ? 'Eraser' : 'Freehand pen')),
          targetType === 'brush' && field('Ink color', col.el),
          sz));
      }

      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Board appearance')),
        checkbox('Show dot grid', showGrid, (on) => { showGrid = on; paint(); }),
        field('Canvas tone', el('div', { class: 'row' },
          button('Dark #111', () => { boardBg = '#111111'; paint(); }, { size: 'sm' }),
          button('Paper #f8fafc', () => { boardBg = '#f8fafc'; paint(); }, { size: 'sm' })))));

      const listSec = el('section', { class: 'studio__section' });
      renderLayerList(listSec, layers, {
        selectedId,
        titlePrefix: 'Objects',
        emptyText: 'Pick Sticky note, Box, Diamond, Arrow, or Pen from the left rail to start sketching.',
        onSelect: (id) => { selectedId = id; renderPanel(); paint(); },
        onToggleVis: (id) => { const x = layers.find((l) => l.id === id); if (x) { x.hidden = !x.hidden; snapshot(); renderPanel(); paint(); } },
        onMove: (id, delta) => {
          const i = layers.findIndex((l) => l.id === id);
          const j = i + delta;
          if (i < 0 || j < 0 || j >= layers.length) return;
          const [it] = layers.splice(i, 1);
          layers.splice(j, 0, it);
          snapshot();
          renderPanel();
          paint();
        },
        onDelete: (id) => {
          layers = layers.filter((l) => l.id !== id);
          if (selectedId === id) selectedId = null;
          snapshot();
          renderPanel();
          paint();
        },
      });
      panel.append(listSec);
    }

    function boardCoords(event) {
      const r = previewCanvas.getBoundingClientRect();
      return {
        x: clamp((event.clientX - r.left) * (BOARD_W / Math.max(1, r.width)), 0, BOARD_W),
        y: clamp((event.clientY - r.top) * (BOARD_H / Math.max(1, r.height)), 0, BOARD_H),
      };
    }

    previewCanvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      previewCanvas.setPointerCapture(e.pointerId);
      if (activeTool === 'pan' || spacePan) {
        dragOp = { mode: 'pan', x: e.clientX, y: e.clientY, sl: viewport.scrollLeft, st: viewport.scrollTop };
        return;
      }
      const pt = boardCoords(e);

      const sel = selectedId ? layers.find((l) => l.id === selectedId) : null;
      if (sel && activeTool !== 'brush' && activeTool !== 'eraser') {
        const hId = hitTestHandle(sel, pt.x, pt.y, 16);
        if (hId) {
          dragOp = { mode: 'resize', id: sel.id, handleId: hId, moved: false };
          return;
        }
      }

      if (activeTool === 'select') {
        const hit = [...layers].reverse().find((l) => hitTestLayer(l, pt.x, pt.y));
        selectedId = hit ? hit.id : null;
        if (hit) dragOp = { mode: 'move', id: hit.id, sx: pt.x, sy: pt.y, orig: clone(hit), moved: false };
        renderPanel();
        paint();
        return;
      }

      if (activeTool === 'text') {
        const layer = { id: `w${seq += 1}`, type: 'text', x: pt.x, y: pt.y, ...clone(defaults.text) };
        layers.push(layer);
        selectedId = layer.id;
        snapshot();
        renderPanel();
        paint();
        return;
      }

      if (activeTool === 'note') {
        const layer = { id: `w${seq += 1}`, type: 'note', x: clamp(pt.x - 90, 8, BOARD_W - 188), y: clamp(pt.y - 60, 8, BOARD_H - 128), w: 180, h: 120, ...clone(defaults.note) };
        layers.push(layer);
        selectedId = layer.id;
        snapshot();
        renderPanel();
        paint();
        return;
      }

      if (activeTool === 'eraser') {
        const before = layers.length;
        layers = layers.filter((l) => !hitTestLayer(l, pt.x, pt.y));
        dragOp = { mode: 'erase', erased: layers.length !== before };
        paint();
        return;
      }

      if (activeTool === 'arrow' || activeTool === 'line') {
        dragOp = { mode: 'draw', draft: { id: `w${seq += 1}`, type: activeTool, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, ...clone(defaults[activeTool]) } };
        return;
      }

      if (activeTool === 'brush') {
        dragOp = { mode: 'draw', draft: { id: `w${seq += 1}`, type: 'brush', points: [pt], ...clone(defaults.brush) } };
        return;
      }

      dragOp = { mode: 'draw', sx: pt.x, sy: pt.y, draft: { id: `w${seq += 1}`, type: activeTool, x: pt.x, y: pt.y, w: 0, h: 0, ...clone(defaults[activeTool] || {}) } };
    });

    previewCanvas.addEventListener('pointermove', (e) => {
      if (!dragOp) return;
      if (dragOp.mode === 'pan') {
        viewport.scrollLeft = dragOp.sl - (e.clientX - dragOp.x);
        viewport.scrollTop = dragOp.st - (e.clientY - dragOp.y);
        return;
      }
      const pt = boardCoords(e);
      if (dragOp.mode === 'resize') {
        dragOp.moved = true;
        const i = layers.findIndex((l) => l.id === dragOp.id);
        if (i >= 0) layers[i] = resizeLayerByHandle(layers[i], dragOp.handleId, pt.x, pt.y);
        paint();
        return;
      }
      if (dragOp.mode === 'move') {
        const dx = pt.x - dragOp.sx;
        const dy = pt.y - dragOp.sy;
        if (Math.hypot(dx, dy) > 1) dragOp.moved = true;
        const i = layers.findIndex((l) => l.id === dragOp.id);
        if (i >= 0) layers[i] = translateLayer(dragOp.orig, dx, dy);
        paint();
        return;
      }
      if (dragOp.mode === 'erase') {
        const before = layers.length;
        layers = layers.filter((l) => !hitTestLayer(l, pt.x, pt.y));
        if (layers.length !== before) { dragOp.erased = true; paint(); }
        return;
      }
      const d = dragOp.draft;
      if (d.type === 'arrow' || d.type === 'line') {
        d.x2 = pt.x;
        d.y2 = pt.y;
      } else if (d.type === 'brush') {
        const last = d.points[d.points.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2) d.points.push(pt);
      } else {
        const box = normalizeBox(dragOp.sx, dragOp.sy, pt.x, pt.y);
        d.x = box.x; d.y = box.y; d.w = box.w; d.h = box.h;
      }
      paint();
    });

    const endOp = () => {
      if (!dragOp) return;
      if ((dragOp.mode === 'move' || dragOp.mode === 'resize') && dragOp.moved) { snapshot(); renderPanel(); }
      else if (dragOp.mode === 'erase' && dragOp.erased) { snapshot(); renderPanel(); }
      else if (dragOp.mode === 'draw') {
        const d = dragOp.draft;
        const ok = (d.type === 'arrow' || d.type === 'line')
          ? Math.hypot(d.x2 - d.x1, d.y2 - d.y1) >= 8
          : d.type === 'brush' ? d.points.length >= 2 : d.w >= 12 && d.h >= 12;
        if (ok) {
          layers.push(d);
          selectedId = d.id;
          snapshot();
          renderPanel();
        }
      }
      dragOp = null;
      paint();
    };
    previewCanvas.addEventListener('pointerup', endOp);
    previewCanvas.addEventListener('pointercancel', endOp);

    const svgDownload = () => downloadText(boardToSvg(layers, boardBg, BOARD_W, BOARD_H), 'whiteboard-diagram.svg', 'image/svg+xml;charset=utf-8');

    const shell = el('div', { class: 'studio' },
      el('div', { class: 'studio__bar' },
        el('span', { class: 'studio__bar-title' }, 'Whiteboard'),
        undoBtn, redoBtn,
        button('Example diagram', () => { layers = starterLayers(); selectedId = null; snapshot(); renderPanel(); paint(); }, { size: 'sm' }),
        button('Clear', () => { layers = []; selectedId = null; snapshot(); renderPanel(); paint(); }, { size: 'sm', icon: 'trash' }),
        button('SVG', svgDownload, { size: 'sm', icon: 'code' }),
        button('Send to tool', async () => {
          const out = renderComposite({ includeSelection: false, includeGrid: false });
          const blob = await encodeCanvas(out, { format: 'png', quality: 0.92 });
          const { openSendFilesDialog } = await import('../app/chain.js');
          openSendFilesDialog([new File([blob], 'whiteboard-diagram.png', { type: 'image/png' })]);
        }, { size: 'sm', icon: 'arrowRight' }),
        button('Export', () => openStudioExportDialog({
          renderFullCanvas: () => renderComposite({ includeSelection: false, includeGrid: false }),
          baseName: 'whiteboard-diagram',
          onDownloadSvg: svgDownload,
        }), { size: 'sm', variant: 'primary', icon: 'download' })),
      el('div', { class: 'studio__workspace' }, rail, stage, panel),
      el('div', { class: 'studio__foot' }, dimFoot, el('span', null, 'Runs in this browser · nothing uploaded')));

    root.append(shell);

    const onKeyDown = (event) => {
      if (event.code === 'Space' && !event.target?.closest?.('input, textarea, select, button')) spacePan = true;
      if (event.target?.closest?.('input, textarea, select')) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        restore(event.shiftKey ? historyIndex + 1 : historyIndex - 1);
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        event.preventDefault();
        layers = layers.filter((l) => l.id !== selectedId);
        selectedId = null;
        snapshot();
        renderPanel();
        paint();
      }
    };
    const onKeyUp = (event) => { if (event.code === 'Space') spacePan = false; };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);

    const ro = new ResizeObserver(() => paint());
    ro.observe(viewport);
    ctx.onCleanup(() => {
      ro.disconnect();
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
    });

    snapshot();
    renderPanel();
    paint();
  },
};
