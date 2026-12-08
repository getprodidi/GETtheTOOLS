import { el } from '../lib/dom.js';
import { FORMATS, encodeCanvas, loadImage, makeCanvas, supportsWebp } from '../lib/imaging.js';
import { clamp, fileStem, formatBytes } from '../lib/format.js';
import { button, field, fileDrop, numberInput, pickFiles, select, slider, stack, toast } from '../ui.js';

const MIN_CROP = 12;
const ASPECTS = [
  ['free', 'Free'], ['1', '1 : 1 (Square)'], ['1.7778', '16 : 9'], ['1.3333', '4 : 3'],
  ['1.5', '3 : 2'], ['0.5625', '9 : 16'], ['0.8', '4 : 5'],
];

export default {
  mount(root, ctx) {
    const view = el('div', { class: 'stack' });
    root.append(view);
    let session = null;

    const open = async (file) => {
      try {
        const image = await loadImage(file);
        session?.destroy();
        session = createCropper(file, image, open);
        view.replaceChildren(session.el);
        session.paint();
      } catch (err) {
        toast(err.message, 'error');
      }
    };

    view.append(fileDrop({
      accept: 'image/*',
      multiple: false,
      label: 'Drop an image here to crop',
      hint: 'Drag the frame corners or type exact pixel coordinates.',
      buttonLabel: 'Choose an image',
      onFiles: ([file]) => open(file),
    }).el);

    ctx.onCleanup(() => session?.destroy());
    if (ctx.files.length) open(ctx.files[0]);
  },
};

function createCropper(file, image, openAnother) {
  const output = { format: 'png', quality: 90 };
  const canvas = el('canvas', { 'aria-label': 'Image preview' });
  const cropLayer = el('div', { class: 'crop-layer' });
  const stage = el('div', { class: 'canvas-stage' }, el('div', { class: 'canvas-frame' }, canvas, cropLayer));
  const box = el('div', { class: 'crop-box' },
    ...['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((h) => el('span', { class: `crop-handle crop-handle--${h}`, 'data-handle': h })));
  cropLayer.append(box);

  let scale = 1;
  let rect = null;
  let aspect = null;
  let drag = null;

  const inputs = {
    x: numberInput(0, { min: 0, step: 1 }),
    y: numberInput(0, { min: 0, step: 1 }),
    w: numberInput(0, { min: 1, step: 1 }),
    h: numberInput(0, { min: 1, step: 1 }),
  };
  const info = el('p', { class: 'muted' });

  const bounds = () => ({ w: canvas.clientWidth, h: canvas.clientHeight });

  function placeCrop() {
    if (!rect) return;
    box.style.left = `${rect.x}px`;
    box.style.top = `${rect.y}px`;
    box.style.width = `${rect.w}px`;
    box.style.height = `${rect.h}px`;
  }

  function syncInputs() {
    if (!rect) return;
    for (const key of Object.keys(inputs)) {
      if (document.activeElement !== inputs[key]) {
        inputs[key].value = String(Math.max(key === 'w' || key === 'h' ? 1 : 0, Math.round(rect[key] / scale)));
      }
    }
    const pxW = Math.max(1, Math.round(rect.w / scale));
    const pxH = Math.max(1, Math.round(rect.h / scale));
    info.textContent = `Original: ${image.width} × ${image.height} px (${formatBytes(file.size)}) · Selection: ${pxW} × ${pxH} px`;
  }

  function fitCrop(previousScale) {
    const limit = bounds();
    if (!limit.w || !limit.h) return;
    if (!rect) {
      rect = { x: limit.w * 0.1, y: limit.h * 0.1, w: limit.w * 0.8, h: limit.h * 0.8 };
    } else if (previousScale && previousScale !== scale) {
      const ratio = scale / previousScale;
      rect = { x: rect.x * ratio, y: rect.y * ratio, w: rect.w * ratio, h: rect.h * ratio };
    }
    rect.w = Math.min(rect.w, limit.w);
    rect.h = Math.min(rect.h, limit.h);
    rect.x = clamp(rect.x, 0, limit.w - rect.w);
    rect.y = clamp(rect.y, 0, limit.h - rect.h);
    syncInputs();
  }

  function constrain(next) {
    const limit = bounds();
    const w = Math.min(Math.max(next.w, Math.min(MIN_CROP, limit.w)), limit.w);
    const h = Math.min(Math.max(next.h, Math.min(MIN_CROP, limit.h)), limit.h);
    return { w, h, x: clamp(next.x, 0, limit.w - w), y: clamp(next.y, 0, limit.h - h) };
  }

  function resized(handle, dx, dy) {
    const start = drag.start;
    let left = start.x;
    let top = start.y;
    let right = start.x + start.w;
    let bottom = start.y + start.h;
    if (handle.includes('w')) left = start.x + dx;
    if (handle.includes('e')) right = start.x + start.w + dx;
    if (handle.includes('n')) top = start.y + dy;
    if (handle.includes('s')) bottom = start.y + start.h + dy;
    if (aspect) {
      let w = Math.abs(right - left);
      let h = Math.abs(bottom - top);
      if (w / h > aspect) w = h * aspect;
      else h = w / aspect;
      if (handle.length === 2) {
        if (handle.includes('w')) left = right - w;
        else right = left + w;
        if (handle.includes('n')) top = bottom - h;
        else bottom = top + h;
      } else if (handle === 'n' || handle === 's') {
        left = start.x + start.w / 2 - w / 2;
        right = left + w;
      } else {
        top = start.y + start.h / 2 - h / 2;
        bottom = top + h;
      }
    }
    return constrain({ x: Math.min(left, right), y: Math.min(top, bottom), w: Math.abs(right - left), h: Math.abs(bottom - top) });
  }

  box.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    box.setPointerCapture(event.pointerId);
    drag = { handle: event.target.closest('.crop-handle')?.dataset.handle ?? 'move', x: event.clientX, y: event.clientY, start: { ...rect } };
  });
  box.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    rect = drag.handle === 'move'
      ? constrain({ ...rect, x: drag.start.x + dx, y: drag.start.y + dy })
      : resized(drag.handle, dx, dy);
    placeCrop();
    syncInputs();
  });
  box.addEventListener('pointerup', () => { drag = null; });
  box.addEventListener('pointercancel', () => { drag = null; });

  for (const key of Object.keys(inputs)) {
    inputs[key].addEventListener('input', () => {
      const limit = bounds();
      const val = (Number(inputs[key].value) || 0) * scale;
      const next = { ...rect, [key]: val };
      rect = constrain(next);
      if (limit.w && limit.h) placeCrop();
      syncInputs();
    });
  }

  function applyAspect(value) {
    aspect = value === 'free' ? null : Number(value);
    if (!aspect || !rect) return;
    const limit = bounds();
    let w = rect.w;
    let h = w / aspect;
    if (h > limit.h) {
      h = limit.h;
      w = h * aspect;
    }
    rect = constrain({ x: rect.x, y: rect.y, w, h });
    placeCrop();
    syncInputs();
  }

  function paint() {
    const maxWidth = Math.max(160, stage.clientWidth - 32);
    const maxHeight = Math.max(160, Math.min(window.innerHeight * 0.65, 800));
    const prev = scale;
    scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const context = canvas.getContext('2d');
    context.drawImage(image.source, 0, 0, canvas.width, canvas.height);
    fitCrop(prev);
    placeCrop();
  }

  const qualitySlider = slider({
    label: 'Quality', min: 40, max: 100, value: output.quality, format: (v) => `${v}%`,
    onInput: (v) => { output.quality = v; },
  });
  qualitySlider.hidden = output.format === 'png';

  const formatSel = select(
    [['png', 'PNG'], ['jpeg', 'JPEG'], ...(supportsWebp() ? [['webp', 'WebP']] : [])],
    output.format,
    (v) => {
      output.format = v;
      qualitySlider.hidden = v === 'png';
    },
  );

  async function save() {
    if (!rect) return;
    const sx = clamp(Math.round(rect.x / scale), 0, image.width - 1);
    const sy = clamp(Math.round(rect.y / scale), 0, image.height - 1);
    const sw = clamp(Math.round(rect.w / scale), 1, image.width - sx);
    const sh = clamp(Math.round(rect.h / scale), 1, image.height - sy);
    const out = makeCanvas(sw, sh);
    out.getContext('2d').drawImage(image.source, sx, sy, sw, sh, 0, 0, sw, sh);
    const blob = await encodeCanvas(out, { format: output.format, quality: output.quality / 100 });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${fileStem(file.name)}-cropped.${FORMATS[output.format].ext}`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  const observer = new ResizeObserver(paint);
  observer.observe(stage);

  const elRoot = stack(
    el('div', { class: 'toolbar' },
      button('Reset selection', () => { rect = null; aspect = null; aspectSelect.value = 'free'; paint(); }, { size: 'sm', icon: 'refresh' }),
      el('span', { class: 'toolbar__spacer' }),
      button('Open another image', () => pickFiles({ accept: 'image/*' }).then(([next]) => next && openAnother(next)), { size: 'sm', icon: 'folder' })),
    stage,
    info,
    el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Crop selection'),
      el('div', { class: 'grid-2' },
        field('Aspect ratio', (() => {
          var aspectSelect = select(ASPECTS, 'free', applyAspect);
          return aspectSelect;
        })())),
      el('div', { class: 'grid-2' },
        field('Left (px)', inputs.x),
        field('Top (px)', inputs.y),
        field('Width (px)', inputs.w),
        field('Height (px)', inputs.h))),
    el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Export'),
      el('div', { class: 'row' }, field('Format', formatSel), qualitySlider),
      el('div', { class: 'toolbar' }, button('Download cropped image', save, { variant: 'primary', icon: 'download' }))),
  );

  // Reference aspectSelect cleanly without var hoisting issues.
  const aspectSelect = elRoot.querySelector('select');

  return {
    el: elRoot,
    paint,
    destroy: () => {
      observer.disconnect();
      image.close();
    },
  };
}
