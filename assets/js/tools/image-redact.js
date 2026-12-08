import { openSendFilesDialog } from '../app/chain.js';
import { el } from '../lib/dom.js';
import { formatHex } from '../lib/color.js';
import { clamp, fileStem } from '../lib/format.js';
import { FORMATS, encodeCanvas, loadImage, makeCanvas, supportsFilter } from '../lib/imaging.js';
import { busy, button, colorInput, download, field, fileDrop, notice, segmented, select, slider, stack } from '../ui.js';

const MODES = [['pixelate', 'Pixelate'], ['blur', 'Blur'], ['solid', 'Solid fill']];

export default {
  mount(root, ctx) {
    const state = { mode: 'pixelate', strength: 55, color: '#000000', format: 'png', quality: 90 };
    const regions = [];
    let image = null;
    let file = null;
    let selected = -1;
    let drag = null;

    const canvas = el('canvas', { 'aria-label': 'Picture with redaction areas' });
    const stage = el('div', { class: 'canvas-stage' }, canvas);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const warnSlot = el('div');
    const scratch = document.createElement('canvas');
    const work = el('div', { class: 'stack' });

    const downloadBtn = button('Download redacted image', save, { variant: 'primary', icon: 'download' });
    const sendBtn = button('Send to tool', send, { icon: 'arrowRight' });
    downloadBtn.disabled = true;
    sendBtn.disabled = true;

    const toPx = (region) => ({
      x: region.x * canvas.width,
      y: region.y * canvas.height,
      w: region.w * canvas.width,
      h: region.h * canvas.height,
    });

    function paintRegion(context, region, width, height) {
      const x = region.x * width;
      const y = region.y * height;
      const w = region.w * width;
      const h = region.h * height;
      if (w < 1 || h < 1) return;
      if (state.mode === 'solid') {
        context.fillStyle = state.color;
        context.fillRect(x, y, w, h);
        return;
      }
      const short = Math.min(w, h);
      const scaleX = image.width / width;
      const scaleY = image.height / height;
      const sourceX = x * scaleX;
      const sourceY = y * scaleY;
      const sourceW = w * scaleX;
      const sourceH = h * scaleY;
      if (state.mode === 'blur' && supportsFilter) {
        const radius = Math.max(2, short * (0.02 + (state.strength / 100) * 0.12));
        const pad = radius * 2;
        context.save();
        context.beginPath();
        context.rect(x, y, w, h);
        context.clip();
        context.filter = `blur(${radius}px)`;
        context.drawImage(image.source,
          sourceX - pad * scaleX, sourceY - pad * scaleY, sourceW + pad * 2 * scaleX, sourceH + pad * 2 * scaleY,
          x - pad, y - pad, w + pad * 2, h + pad * 2);
        context.restore();
        return;
      }
      const block = Math.max(2, short * (0.03 + (state.strength / 100) * 0.15));
      scratch.width = Math.max(1, Math.round(w / block));
      scratch.height = Math.max(1, Math.round(h / block));
      const small = scratch.getContext('2d');
      small.imageSmoothingEnabled = true;
      small.drawImage(image.source, sourceX, sourceY, sourceW, sourceH, 0, 0, scratch.width, scratch.height);
      const smoothing = context.imageSmoothingEnabled;
      context.imageSmoothingEnabled = false;
      context.drawImage(scratch, 0, 0, scratch.width, scratch.height, x, y, w, h);
      context.imageSmoothingEnabled = smoothing;
    }

    function outlineRect(region) {
      const box = toPx(region);
      const context = canvas.getContext('2d');
      context.save();
      context.lineWidth = 2;
      context.strokeStyle = '#ffffff';
      context.setLineDash([6, 4]);
      context.strokeRect(box.x + 1, box.y + 1, Math.max(0, box.w - 2), Math.max(0, box.h - 2));
      context.setLineDash([]);
      context.fillStyle = '#ffffff';
      context.fillRect(box.x + box.w - 5, box.y + box.h - 5, 10, 10);
      context.strokeStyle = '#000000';
      context.lineWidth = 1;
      context.strokeRect(box.x + box.w - 5, box.y + box.h - 5, 10, 10);
      context.restore();
    }

    function paint() {
      if (!image) return;
      const context = canvas.getContext('2d');
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image.source, 0, 0, canvas.width, canvas.height);
      for (const region of regions) paintRegion(context, region, canvas.width, canvas.height);
      if (selected >= 0 && regions[selected]) outlineRect(regions[selected]);
      const count = regions.length;
      status.textContent = count
        ? `${count} ${count === 1 ? 'area' : 'areas'} marked. Drag a box to move it, drag its bottom-right corner to resize it.`
        : 'Drag on the picture to mark an area.';
      status.className = 'tool-status';
      downloadBtn.disabled = sendBtn.disabled = count === 0;
    }

    function layout() {
      if (!image) return;
      const available = Math.max(200, stage.clientWidth - 32);
      const limit = Math.min(window.innerHeight * 0.62, 720);
      const scale = Math.min(1, available / image.width, limit / image.height);
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      paint();
    }

    function point(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: clamp((event.clientX - rect.left) * (canvas.width / rect.width), 0, canvas.width),
        y: clamp((event.clientY - rect.top) * (canvas.height / rect.height), 0, canvas.height),
      };
    }

    function hitTest(p) {
      for (let index = regions.length - 1; index >= 0; index -= 1) {
        const box = toPx(regions[index]);
        if (p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h) return index;
      }
      return -1;
    }

    function onCorner(p, index) {
      const box = toPx(regions[index]);
      const reach = Math.max(12, Math.min(box.w, box.h) * 0.2);
      return p.x > box.x + box.w - reach && p.y > box.y + box.h - reach;
    }

    function setRegion(index, x, y, w, h) {
      regions[index] = {
        x: x / canvas.width,
        y: y / canvas.height,
        w: w / canvas.width,
        h: h / canvas.height,
      };
    }

    function hover(event) {
      if (!image || drag) return;
      const p = point(event);
      const index = hitTest(p);
      canvas.style.cursor = index < 0 ? 'crosshair' : onCorner(p, index) ? 'nwse-resize' : 'move';
    }

    canvas.addEventListener('pointerdown', (event) => {
      if (!image) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      const p = point(event);
      const index = hitTest(p);
      if (index >= 0) {
        selected = index;
        const box = toPx(regions[index]);
        drag = onCorner(p, index)
          ? { kind: 'resize', index, start: p, box }
          : { kind: 'move', index, start: p, box };
      } else {
        regions.push({ x: p.x / canvas.width, y: p.y / canvas.height, w: 0, h: 0 });
        selected = regions.length - 1;
        drag = { kind: 'new', index: selected, start: p };
      }
      paint();
    });

    canvas.addEventListener('pointermove', (event) => {
      if (!drag) {
        hover(event);
        return;
      }
      const p = point(event);
      const width = canvas.width;
      const height = canvas.height;
      if (drag.kind === 'new') {
        setRegion(drag.index,
          Math.min(drag.start.x, p.x), Math.min(drag.start.y, p.y),
          Math.abs(p.x - drag.start.x), Math.abs(p.y - drag.start.y));
      } else if (drag.kind === 'move') {
        const x = clamp(drag.box.x + (p.x - drag.start.x), 0, width - drag.box.w);
        const y = clamp(drag.box.y + (p.y - drag.start.y), 0, height - drag.box.h);
        setRegion(drag.index, x, y, drag.box.w, drag.box.h);
      } else {
        const x = drag.box.x;
        const y = drag.box.y;
        const w = clamp(p.x - x, 4, width - x);
        const h = clamp(p.y - y, 4, height - y);
        setRegion(drag.index, x, y, w, h);
      }
      paint();
    });

    function finish() {
      if (!drag) return;
      if (drag.kind === 'new') {
        const box = toPx(regions[drag.index]);
        if (box.w < 6 || box.h < 6) {
          regions.splice(drag.index, 1);
          selected = -1;
        }
      }
      drag = null;
      paint();
    }

    canvas.addEventListener('pointerup', finish);
    canvas.addEventListener('pointercancel', finish);
    canvas.addEventListener('pointerleave', () => { if (!drag) canvas.style.cursor = 'crosshair'; });

    function removeLast() {
      if (!regions.length) return;
      regions.pop();
      selected = -1;
      paint();
    }

    function clearAll() {
      regions.length = 0;
      selected = -1;
      paint();
    }

    async function build() {
      const output = makeCanvas(image.width, image.height);
      const context = output.getContext('2d');
      context.drawImage(image.source, 0, 0, image.width, image.height);
      for (const region of regions) paintRegion(context, region, output.width, output.height);
      const blob = await encodeCanvas(output, { format: state.format, quality: state.quality / 100 });
      return { blob, name: `${fileStem(file.name)}-redacted.${FORMATS[state.format].ext}` };
    }

    async function save() {
      await busy(downloadBtn, async () => {
        const result = await build();
        download(result.blob, result.name);
      });
    }

    async function send() {
      await busy(sendBtn, async () => {
        const result = await build();
        openSendFilesDialog([new File([result.blob], result.name, { type: result.blob.type || 'image/png' })]);
      });
    }

    async function open(next) {
      warnSlot.replaceChildren();
      try {
        const loaded = await loadImage(next);
        image?.close();
        image = loaded;
        file = next;
        regions.length = 0;
        selected = -1;
        drag = null;
        work.hidden = false;
        layout();
      } catch (error) {
        warnSlot.replaceChildren(notice(error.message, 'error'));
      }
    }

    const mode = segmented('redact-mode', MODES, state.mode, (value) => {
      state.mode = value;
      syncMode();
      paint();
    });
    const strength = slider({
      label: 'Strength', min: 5, max: 100, step: 5, value: state.strength,
      format: (value) => `${value}%`,
      onInput: (value) => {
        state.strength = value;
        paint();
      },
    });
    const color = field('Fill colour', colorInput(state.color, ({ valid, color: value }) => {
      if (valid) {
        state.color = formatHex(value).slice(0, 7);
        paint();
      }
    }).el);
    const syncMode = () => {
      strength.hidden = state.mode === 'solid';
      color.hidden = state.mode !== 'solid';
    };
    syncMode();

    const format = select([['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP']], state.format, (value) => {
      state.format = value;
      quality.hidden = value === 'png';
    });
    const quality = slider({
      label: 'Quality', min: 40, max: 100, value: state.quality,
      format: (value) => `${value}%`,
      onInput: (value) => { state.quality = value; },
    });
    quality.hidden = true;

    work.append(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Redaction'),
        field('Effect', mode),
        strength,
        color,
        el('div', { class: 'grid-2' }, field('Save as', format), quality)),
      notice('Blur and pixelation can sometimes be reversed when the area is small or the strength is low. Solid fill is the safest for anything sensitive.', 'warn'),
      supportsFilter ? '' : notice('This browser has no canvas blur, so the blur effect falls back to pixelation.', 'info'),
      stage,
      el('div', { class: 'toolbar' },
        downloadBtn,
        sendBtn,
        button('Remove last area', removeLast, { size: 'sm' }),
        button('Clear all', clearAll, { size: 'sm' })),
      status,
      warnSlot,
    );
    work.hidden = true;

    const observer = new ResizeObserver(() => { if (image) layout(); });
    observer.observe(stage);
    ctx.onCleanup(() => {
      observer.disconnect();
      image?.close();
    });

    root.append(stack(fileDrop({
      accept: 'image/*',
      multiple: false,
      label: 'Drop a picture here to redact it',
      hint: 'Mark each area with the mouse, then download a copy with the effect written into the pixels.',
      onFiles: ([next]) => next && open(next),
    }).el, work));

    if (ctx.files.length) open(ctx.files[0]);
  },
};
