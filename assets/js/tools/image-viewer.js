import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { loadImage } from '../lib/imaging.js';
import { state as appState } from '../app/state.js';
import { button, checkbox, fileDrop, slider, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let items = [];
    let index = 0;
    let zoom = 100;
    let rotation = 0;
    let flipH = false;
    let panX = 0;
    let panY = 0;
    let dragging = false;
    let lastPt = null;

    const canvas = el('canvas', {
      class: 'preview-canvas',
      style: { cursor: 'grab', touchAction: 'none', maxWidth: '100%' },
    });
    const stage = el('div', { class: 'preview-stage', tabindex: '0', 'aria-label': 'Image viewer viewport' }, canvas);
    stage.hidden = true;

    const statSlot = el('div');
    const pixelMeta = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open one or more images to zoom, pan, rotate, and inspect pixels.');

    const zoomSlider = slider({
      label: 'Zoom', min: 10, max: 500, step: 10, value: 100,
      format: (v) => `${v}%`,
      onInput: (v) => { zoom = v; paint(); },
    });
    const setZoomSlider = (v) => {
      zoom = v;
      const inp = zoomSlider.querySelector('input');
      const out = zoomSlider.querySelector('output');
      if (inp) inp.value = String(v);
      if (out) out.textContent = `${v}%`;
    };
    const gridCheck = checkbox('Show dark viewer mat', true, () => { paint(); });

    const prevBtn = button('Prev', () => step(-1), { size: 'sm' });
    const nextBtn = button('Next', () => step(1), { size: 'sm' });
    const fitBtn = button('Fit (100%)', () => { setZoomSlider(100); panX = 0; panY = 0; paint(); }, { size: 'sm' });
    const rotBtn = button('Rotate 90°', () => { rotation = (rotation + 90) % 360; paint(); }, { size: 'sm' });
    const flipBtn = button('Flip H', () => { flipH = !flipH; paint(); }, { size: 'sm' });
    prevBtn.disabled = nextBtn.disabled = fitBtn.disabled = rotBtn.disabled = flipBtn.disabled = true;

    function step(delta) {
      if (!items.length) return;
      index = (index + delta + items.length) % items.length;
      panX = 0;
      panY = 0;
      rotation = 0;
      paint();
    }

    function paint() {
      const cur = items[index];
      if (!cur) return;
      const img = cur.img;
      const swapped = rotation === 90 || rotation === 270;
      const srcW = swapped ? img.height : img.width;
      const srcH = swapped ? img.width : img.height;
      const viewW = Math.min(920, Math.max(320, srcW));
      const viewH = Math.min(540, Math.max(220, Math.round((srcH / srcW) * viewW)));
      canvas.width = viewW;
      canvas.height = viewH;

      const c = canvas.getContext('2d');
      c.fillStyle = gridCheck.checked ? '#111111' : '#f4f4f5';
      c.fillRect(0, 0, viewW, viewH);

      const fitScale = Math.min(viewW / srcW, viewH / srcH);
      const scale = fitScale * (zoom / 100);
      c.save();
      c.translate(viewW / 2 + panX, viewH / 2 + panY);
      c.rotate((rotation * Math.PI) / 180);
      c.scale(flipH ? -scale : scale, scale);
      c.drawImage(img.source ?? img, -img.width / 2, -img.height / 2);
      c.restore();

      stage.hidden = false;
      prevBtn.disabled = nextBtn.disabled = items.length < 2;
      fitBtn.disabled = rotBtn.disabled = flipBtn.disabled = false;
      const mp = ((img.width * img.height) / 1e6).toFixed(2);
      statSlot.replaceChildren(stats([
        ['File', `${index + 1} / ${items.length}: ${cur.file.name}`],
        ['Dimensions', `${img.width} × ${img.height} px`],
        ['Megapixels', `${mp} MP`],
        ['Size', formatBytes(cur.file.size)],
      ]));
      pixelMeta.textContent = 'Drag to pan, scroll or slider to zoom, Left/Right arrows to step.';
      pixelMeta.className = 'tool-status is-ok';
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (!items.length) return;
      dragging = true;
      lastPt = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!items.length) return;
      if (dragging && lastPt) {
        const dx = e.clientX - lastPt.x;
        const dy = e.clientY - lastPt.y;
        lastPt = { x: e.clientX, y: e.clientY };
        panX += dx;
        panY += dy;
        paint();
        return;
      }
      const r = canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(canvas.width - 1, Math.floor(((e.clientX - r.left) / r.width) * canvas.width)));
      const y = Math.max(0, Math.min(canvas.height - 1, Math.floor(((e.clientY - r.top) / r.height) * canvas.height)));
      const p = canvas.getContext('2d').getImageData(x, y, 1, 1).data;
      const hex = `#${[p[0], p[1], p[2]].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
      pixelMeta.textContent = `Canvas (${x}, ${y}) RGB(${p[0]}, ${p[1]}, ${p[2]}) ${hex}`;
    });
    canvas.addEventListener('pointerup', () => { dragging = false; canvas.style.cursor = 'grab'; });
    canvas.addEventListener('wheel', (e) => {
      if (!items.length) return;
      e.preventDefault();
      setZoomSlider(Math.max(10, Math.min(500, zoom + (e.deltaY < 0 ? 20 : -20))));
      paint();
    }, { passive: false });

    const onKey = (e) => {
      if (document.activeElement?.tagName === 'INPUT' || !items.length) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (e.key === '+' || e.key === '=') { setZoomSlider(Math.min(500, zoom + 20)); paint(); }
      else if (e.key === '-') { setZoomSlider(Math.max(10, zoom - 20)); paint(); }
      else if (e.key === '0') { setZoomSlider(100); panX = 0; panY = 0; paint(); }
    };
    document.addEventListener('keydown', onKey);
    appState.onLeave(() => {
      document.removeEventListener('keydown', onKey);
      items.forEach((it) => it.img.close?.());
    });

    async function loadFiles(files) {
      const list = [...files];
      if (!list.length) return;
      items.forEach((it) => it.img.close?.());
      items = [];
      for (const file of list) {
        try {
          const img = await loadImage(file);
          items.push({ file, img });
        } catch {
          // Skip non-image selections without crashing the batch.
        }
      }
      if (!items.length) {
        pixelMeta.textContent = 'Could not decode any selected image.';
        pixelMeta.className = 'tool-status is-error';
        return;
      }
      index = 0;
      setZoomSlider(100);
      rotation = 0;
      flipH = false;
      panX = 0;
      panY = 0;
      paint();
    }

    const drop = fileDrop({
      accept: 'image/*',
      multiple: true,
      label: 'Drop one or many images to view',
      onFiles: loadFiles,
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('div', { class: 'toolbar' }, prevBtn, nextBtn, fitBtn, rotBtn, flipBtn),
        zoomSlider,
        gridCheck),
      statSlot,
      pixelMeta,
      stage,
    ));

    if (ctx.files?.length) loadFiles(ctx.files);
  },
};
