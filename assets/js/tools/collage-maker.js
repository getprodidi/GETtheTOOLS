import { el } from '../lib/dom.js';
import { clamp } from '../lib/format.js';
import { encodeCanvas, loadImage, makeCanvas } from '../lib/imaging.js';
import { ASPECT_RATIOS, GRADIENT_PRESETS, SOLID_PRESETS } from '../lib/studio-core.js';
import { buildZoomBar, openStudioExportDialog, wireImagePaste } from '../lib/studio-ui.js';
import {
  button, checkbox, colorInput, field, fileDrop, icon, pickFiles,
  segmented, slider, stack, toast,
} from '../ui.js';

const LAYOUTS = [
  ['auto', 'Auto'],
  ['2h', '2-up'],
  ['2v', '2x1'],
  ['bento', 'Bento'],
  ['2x2', '2x2'],
  ['3x2', '3x2'],
  ['strip', 'Strip'],
];

const COLLAGE_ASPECTS = ASPECT_RATIOS.filter((a) => a.ratio !== null).map((a) => [a.id, a.label]);

const SAMPLE_CARDS = [
  ['Morning Ridge', '#1e3a8a', '#f59e0b'],
  ['Pine Canopy', '#064e3b', '#34d399'],
  ['Slate Studio', '#18181b', '#71717a'],
  ['Rose Horizon', '#831843', '#fb7185'],
];

function makeSampleImage([title, c1, c2], idx) {
  const c = makeCanvas(640, 480);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, c.width, c.height);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.arc(480 - idx * 40, 140, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(10,10,10,0.28)';
  ctx.beginPath();
  ctx.moveTo(0, 480);
  ctx.lineTo(220, 250);
  ctx.lineTo(440, 390);
  ctx.lineTo(640, 210);
  ctx.lineTo(640, 480);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(title, 32, 432);
  return { source: c, width: c.width, height: c.height, close: () => {} };
}

function computeSlots(count, layout, w, h, pad, gap) {
  const iw = Math.max(20, w - pad * 2);
  const ih = Math.max(20, h - pad * 2);
  if (count <= 0) return [];

  if (layout === 'bento' && count >= 3) {
    const halfW = (iw - gap) / 2;
    const halfH = (ih - gap) / 2;
    const slots = [
      { x: pad, y: pad, w: halfW, h: ih },
      { x: pad + halfW + gap, y: pad, w: halfW, h: halfH },
      { x: pad + halfW + gap, y: pad + halfH + gap, w: halfW, h: halfH },
    ];
    return slots.slice(0, count);
  }

  let cols = 1;
  let rows = 1;
  if (layout === '2h') { cols = Math.min(2, count); rows = Math.ceil(count / cols); }
  else if (layout === '2v') { cols = 1; rows = count; }
  else if (layout === '2x2') { cols = 2; rows = Math.max(1, Math.ceil(count / 2)); }
  else if (layout === '3x2') { cols = 3; rows = Math.max(1, Math.ceil(count / 3)); }
  else if (layout === 'strip') { cols = count; rows = 1; }
  else {
    cols = count <= 1 ? 1 : count <= 4 ? 2 : 3;
    rows = Math.ceil(count / cols);
  }

  const cellW = (iw - gap * (cols - 1)) / cols;
  const cellH = (ih - gap * (rows - 1)) / rows;
  const slots = [];
  for (let i = 0; i < count; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    slots.push({
      x: pad + col * (cellW + gap),
      y: pad + row * (cellH + gap),
      w: cellW,
      h: cellH,
    });
  }
  return slots;
}

export default {
  mount(root, ctx) {
    const view = el('div', { class: 'stack' });
    root.append(view);

    let studio = null;
    let pasteCleanup = null;

    function createWorkspace(initialItems) {
      const cfg = {
        layout: 'auto',
        aspect: '1:1',
        gap: 16,
        padding: 24,
        radius: 12,
        bgType: 'solid',
        solidColor: '#0d0e10',
        gradPreset: 'slate',
        gradStart: '#18181b',
        gradEnd: '#52525b',
        gradAngle: 135,
        fitMode: 'cover',
        numbered: false,
      };

      const items = initialItems.map((entry, idx) => ({
        id: `c${idx + 1}`,
        image: entry.image,
        name: entry.name,
        panX: 0,
        panY: 0,
      }));
      let seq = items.length + 1;
      let activeTab = 'layout';
      let selectedIdx = 0;
      let zoomFactor = null;
      let dragState = null;

      const previewCanvas = el('canvas', { 'aria-label': 'Collage canvas preview' });
      const frameBox = el('div', { class: 'studio__frame' }, previewCanvas);
      const viewport = el('div', { class: 'studio__viewport' }, frameBox);
      const zoomBar = buildZoomBar({
        onZoomOut: () => { zoomFactor = clamp((zoomFactor || 1) / 1.25, 0.25, 2.5); paint(); },
        onPreset: (f) => { zoomFactor = f; paint(); },
        onZoomIn: () => { zoomFactor = clamp((zoomFactor || 1) * 1.25, 0.25, 2.5); paint(); },
        onFit: () => { zoomFactor = null; paint(); },
      });
      const stage = el('div', { class: 'studio__stage' }, viewport, zoomBar.el);
      const panel = el('aside', { class: 'studio__panel', 'aria-label': 'Collage inspector' });
      const dimFoot = el('span', { class: 'studio__foot-status' });

      function outputDims() {
        const spec = ASPECT_RATIOS.find((a) => a.id === cfg.aspect) || ASPECT_RATIOS[3];
        const base = 1440;
        const r = spec.ratio || 1;
        return r >= 1
          ? { width: base, height: Math.round(base / r) }
          : { width: Math.round(base * r), height: base };
      }

      function renderComposite({ includeSelection = false } = {}) {
        const { width: w, height: h } = outputDims();
        const out = makeCanvas(w, h);
        const c = out.getContext('2d');

        if (cfg.bgType === 'gradient') {
          const rad = (cfg.gradAngle * Math.PI) / 180;
          const dx = Math.cos(rad) * w * 0.5;
          const dy = Math.sin(rad) * h * 0.5;
          const g = c.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
          g.addColorStop(0, cfg.gradStart);
          g.addColorStop(1, cfg.gradEnd);
          c.fillStyle = g;
        } else {
          c.fillStyle = cfg.solidColor;
        }
        c.fillRect(0, 0, w, h);

        const shown = cfg.layout === 'bento' ? items.slice(0, 3) : items;
        const slots = computeSlots(shown.length, cfg.layout, w, h, cfg.padding, cfg.gap);

        shown.forEach((item, idx) => {
          const slot = slots[idx];
          if (!slot) return;
          c.save();
          c.beginPath();
          c.roundRect(slot.x, slot.y, slot.w, slot.h, Math.min(cfg.radius, Math.min(slot.w, slot.h) / 2));
          c.clip();

          const img = item.image;
          const coverScale = Math.max(slot.w / img.width, slot.h / img.height);
          const containScale = Math.min(slot.w / img.width, slot.h / img.height);
          const sc = cfg.fitMode === 'contain' ? containScale : coverScale;
          const dw = img.width * sc;
          const dh = img.height * sc;
          const extraX = Math.max(0, (dw - slot.w) / 2);
          const extraY = Math.max(0, (dh - slot.h) / 2);
          const ox = slot.x + (slot.w - dw) / 2 + clamp(item.panX, -1, 1) * extraX;
          const oy = slot.y + (slot.h - dh) / 2 + clamp(item.panY, -1, 1) * extraY;
          c.drawImage(img.source, ox, oy, dw, dh);

          if (cfg.numbered) {
            const br = 18;
            c.fillStyle = 'rgba(10, 10, 10, 0.8)';
            c.beginPath();
            c.arc(slot.x + 26, slot.y + 26, br, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = '#ffffff';
            c.font = '700 16px "Geist Mono", monospace';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(String(idx + 1), slot.x + 26, slot.y + 27);
          }
          c.restore();

          if (includeSelection && idx === selectedIdx) {
            c.save();
            c.strokeStyle = '#ffffff';
            c.lineWidth = 4;
            c.setLineDash([8, 6]);
            c.strokeRect(slot.x + 2, slot.y + 2, Math.max(4, slot.w - 4), Math.max(4, slot.h - 4));
            c.restore();
          }
        });

        return { canvas: out, slots };
      }

      let lastSlots = [];

      function paint() {
        const res = renderComposite({ includeSelection: true });
        lastSlots = res.slots;
        const out = res.canvas;
        previewCanvas.width = out.width;
        previewCanvas.height = out.height;
        previewCanvas.getContext('2d').drawImage(out, 0, 0);

        const maxW = Math.max(200, viewport.clientWidth - 32);
        const maxH = Math.max(200, Math.min(540, window.innerHeight * 0.62));
        const fitScale = Math.min(1, maxW / out.width, maxH / out.height);
        const scale = zoomFactor ?? fitScale;
        previewCanvas.style.width = `${Math.max(1, Math.round(out.width * scale))}px`;
        previewCanvas.style.height = `${Math.max(1, Math.round(out.height * scale))}px`;

        zoomBar.setLabel(`${Math.round(scale * 100)}%`);
        dimFoot.textContent = `${items.length} photos · ${out.width} × ${out.height} (${cfg.aspect})`;
      }

      const railButtons = new Map();
      const rail = el('div', { class: 'studio__rail', role: 'toolbar', 'aria-label': 'Collage tools' },
        [
          { id: 'layout', label: 'Layout & spacing', icon: 'grid' },
          { id: 'bg', label: 'Background', icon: 'palette' },
          { id: 'photos', label: 'Manage photos', icon: 'image' },
        ].map((t) => {
          const btn = el('button', {
            type: 'button',
            class: `studio__tool${t.id === activeTab ? ' is-active' : ''}`,
            'aria-label': t.label,
            title: t.label,
            'aria-pressed': String(t.id === activeTab),
            onClick: () => {
              activeTab = t.id;
              for (const [k, node] of railButtons) {
                node.classList.toggle('is-active', k === activeTab);
                node.setAttribute('aria-pressed', String(k === activeTab));
              }
              renderPanel();
            },
          }, icon(t.icon, 18));
          railButtons.set(t.id, btn);
          return btn;
        }));

      function renderPanel() {
        panel.replaceChildren();
        if (activeTab === 'layout') {
          panel.append(
            el('section', { class: 'studio__section' },
              el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Grid template')),
              segmented('col-layout', LAYOUTS, cfg.layout, (v) => { cfg.layout = v; paint(); }),
              field('Aspect ratio', segmented('col-aspect', COLLAGE_ASPECTS, cfg.aspect, (v) => { cfg.aspect = v; paint(); })),
              field('Photo fit', segmented('col-fit', [['cover', 'Cover'], ['contain', 'Contain']], cfg.fitMode, (v) => { cfg.fitMode = v; paint(); }))),
            el('section', { class: 'studio__section' },
              el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Spacing & style')),
              slider({ label: 'Gap', min: 0, max: 64, step: 2, value: cfg.gap, format: (v) => `${v}px`, onInput: (v) => { cfg.gap = v; paint(); } }),
              slider({ label: 'Padding', min: 0, max: 96, step: 2, value: cfg.padding, format: (v) => `${v}px`, onInput: (v) => { cfg.padding = v; paint(); } }),
              slider({ label: 'Corner radius', min: 0, max: 48, step: 2, value: cfg.radius, format: (v) => `${v}px`, onInput: (v) => { cfg.radius = v; paint(); } }),
              checkbox('Show slide numbers', cfg.numbered, (on) => { cfg.numbered = on; paint(); })),
          );
          return;
        }

        if (activeTab === 'bg') {
          const sec = el('section', { class: 'studio__section' },
            el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Background')),
            segmented('col-bg', [['solid', 'Solid'], ['gradient', 'Gradient']], cfg.bgType, (v) => { cfg.bgType = v; renderPanel(); paint(); }));
          if (cfg.bgType === 'solid') {
            sec.append(el('div', { class: 'studio__swatches' },
              SOLID_PRESETS.map((hex) => el('button', {
                type: 'button',
                class: `studio__swatch${cfg.solidColor.toLowerCase() === hex ? ' is-active' : ''}`,
                style: { background: hex },
                'aria-label': `Solid color ${hex}`,
                onClick: () => { cfg.solidColor = hex; renderPanel(); paint(); },
              }))));
            sec.append(field('Color', colorInput(cfg.solidColor, ({ text, valid }) => { if (valid) { cfg.solidColor = text; paint(); } }).el));
          } else {
            sec.append(el('div', { class: 'studio__swatches' },
              GRADIENT_PRESETS.map((p) => el('button', {
                type: 'button',
                class: `studio__swatch${cfg.gradPreset === p.id ? ' is-active' : ''}`,
                style: { background: `linear-gradient(${p.angle}deg, ${p.start}, ${p.end})` },
                'aria-label': `${p.label} gradient`,
                onClick: () => { cfg.gradPreset = p.id; cfg.gradStart = p.start; cfg.gradEnd = p.end; cfg.gradAngle = p.angle; renderPanel(); paint(); },
              }))));
            sec.append(
              field('Start', colorInput(cfg.gradStart, ({ text, valid }) => { if (valid) { cfg.gradPreset = ''; cfg.gradStart = text; paint(); } }).el),
              field('End', colorInput(cfg.gradEnd, ({ text, valid }) => { if (valid) { cfg.gradPreset = ''; cfg.gradEnd = text; paint(); } }).el),
            );
          }
          panel.append(sec);
          return;
        }

        const list = el('ul', { class: 'studio-layers' }, items.map((item, idx) => (
          el('li', { class: `studio-layer${idx === selectedIdx ? ' is-selected' : ''}` },
            el('button', { type: 'button', class: 'studio-layer__name', onClick: () => { selectedIdx = idx; renderPanel(); paint(); } }, `${idx + 1}. ${item.name}`),
            el('div', { class: 'studio-layer__acts' },
              idx > 0 && button('', () => { const [m] = items.splice(idx, 1); items.splice(idx - 1, 0, m); selectedIdx = idx - 1; renderPanel(); paint(); }, { size: 'sm', icon: 'arrowUp', 'aria-label': 'Move earlier' }),
              idx < items.length - 1 && button('', () => { const [m] = items.splice(idx, 1); items.splice(idx + 1, 0, m); selectedIdx = idx + 1; renderPanel(); paint(); }, { size: 'sm', icon: 'arrowDown', 'aria-label': 'Move later' }),
              items.length > 1 && button('', () => { items.splice(idx, 1)[0].image.close?.(); selectedIdx = Math.min(selectedIdx, items.length - 1); renderPanel(); paint(); }, { size: 'sm', icon: 'trash', 'aria-label': 'Remove photo' })))
        )));

        panel.append(el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, `Photos (${items.length})`)),
          button('Add more photos', addMoreFiles, { size: 'sm', icon: 'plus' }),
          list,
          el('p', { class: 'field__hint' }, 'Drag inside any cell on the canvas to adjust its crop position.')));
      }

      async function addMoreFiles() {
        const picked = await pickFiles({ accept: 'image/*', multiple: true });
        for (const f of picked) {
          try {
            const img = await loadImage(f);
            items.push({ id: `c${seq += 1}`, image: img, name: f.name, panX: 0, panY: 0 });
          } catch (err) {
            toast(err.message || `Could not open ${f.name}`, 'error');
          }
        }
        renderPanel();
        paint();
      }

      previewCanvas.addEventListener('pointerdown', (e) => {
        const rect = previewCanvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (previewCanvas.width / Math.max(1, rect.width));
        const y = (e.clientY - rect.top) * (previewCanvas.height / Math.max(1, rect.height));
        const hitIdx = lastSlots.findIndex((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h);
        if (hitIdx < 0 || !items[hitIdx]) return;
        selectedIdx = hitIdx;
        previewCanvas.setPointerCapture(e.pointerId);
        dragState = { idx: hitIdx, startX: e.clientX, startY: e.clientY, origPanX: items[hitIdx].panX, origPanY: items[hitIdx].panY };
        renderPanel();
        paint();
      });

      previewCanvas.addEventListener('pointermove', (e) => {
        if (!dragState) return;
        const item = items[dragState.idx];
        if (!item) return;
        item.panX = clamp(dragState.origPanX + (e.clientX - dragState.startX) / 80, -1, 1);
        item.panY = clamp(dragState.origPanY + (e.clientY - dragState.startY) / 80, -1, 1);
        paint();
      });
      const endDrag = () => { dragState = null; };
      previewCanvas.addEventListener('pointerup', endDrag);
      previewCanvas.addEventListener('pointercancel', endDrag);

      const shell = el('div', { class: 'studio' },
        el('div', { class: 'studio__bar' },
          el('span', { class: 'studio__bar-title' }, 'Collage'),
          button('Add photos', addMoreFiles, { size: 'sm', icon: 'plus' }),
          button('Swap pair', () => {
            if (items.length < 2) return;
            const next = (selectedIdx + 1) % items.length;
            [items[selectedIdx], items[next]] = [items[next], items[selectedIdx]];
            selectedIdx = next;
            renderPanel();
            paint();
          }, { size: 'sm', icon: 'swap' }),
          button('Send to tool', async () => {
            const full = renderComposite().canvas;
            const blob = await encodeCanvas(full, { format: 'png', quality: 0.92 });
            const { openSendFilesDialog } = await import('../app/chain.js');
            openSendFilesDialog([new File([blob], 'collage.png', { type: 'image/png' })]);
          }, { size: 'sm', icon: 'arrowRight' }),
          button('Export', () => openStudioExportDialog({
            renderFullCanvas: () => renderComposite().canvas,
            baseName: 'collage',
          }), { size: 'sm', variant: 'primary', icon: 'download' }),
          button('Reset', () => showDropzone(), { size: 'sm', icon: 'folder' })),
        el('div', { class: 'studio__workspace' }, rail, stage, panel),
        el('div', { class: 'studio__foot' }, dimFoot, el('span', null, 'Runs in this browser · nothing uploaded')));

      const ro = new ResizeObserver(() => paint());
      ro.observe(viewport);
      renderPanel();
      paint();

      return {
        el: shell,
        addFiles: async (files) => {
          for (const f of files) {
            try {
              const img = await loadImage(f);
              items.push({ id: `c${seq += 1}`, image: img, name: f.name, panX: 0, panY: 0 });
            } catch (err) {
              toast(err.message || `Could not open ${f.name}`, 'error');
            }
          }
          renderPanel();
          paint();
        },
        destroy() {
          ro.disconnect();
          items.forEach((it) => it.image.close?.());
        },
      };
    }

    async function openFiles(files) {
      const imgs = [];
      for (const f of files) {
        try {
          imgs.push({ image: await loadImage(f), name: f.name });
        } catch (err) {
          toast(err.message || `Could not load ${f.name}`, 'error');
        }
      }
      if (!imgs.length) return;
      if (studio) return studio.addFiles(files);
      studio = createWorkspace(imgs);
      view.replaceChildren(studio.el);
    }

    function openExamples() {
      studio?.destroy();
      const samples = SAMPLE_CARDS.map((card, i) => ({ image: makeSampleImage(card, i), name: `sample-${i + 1}.png` }));
      studio = createWorkspace(samples);
      view.replaceChildren(studio.el);
    }

    function showDropzone() {
      studio?.destroy();
      studio = null;
      const drop = fileDrop({
        accept: 'image/*',
        multiple: true,
        label: 'Drop photos to create a collage',
        hint: 'Arrange 1 to 9 images in grid, bento, or carousel templates with custom gap, radius, and background.',
        buttonLabel: 'Choose photos',
        onFiles: openFiles,
      });
      drop.el.append(el('div', { class: 'studio__drop-hints' },
        el('span', null, 'or paste images with Ctrl+V'),
        button('Load example photos', openExamples, { size: 'sm' })));
      view.replaceChildren(drop.el);
    }

    pasteCleanup = wireImagePaste((file) => openFiles([file]));
    ctx.onCleanup(() => {
      pasteCleanup?.();
      studio?.destroy();
    });

    if (ctx.files?.length) openFiles(ctx.files);
    else showDropzone();
  },
};
