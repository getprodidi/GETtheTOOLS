import { el } from '../lib/dom.js';
import { formatHex, parseColor } from '../lib/color.js';
import { fileStem } from '../lib/format.js';
import { encodeCanvas, loadImage } from '../lib/imaging.js';
import { button, checkbox, colorInput, download, field, fileDrop, segmented, slider, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let image = null;
    let fileName = 'cutout';
    const state = {
      preset: 'white',
      target: '#ffffff',
      tolerance: 32,
      feather: 14,
      despill: true,
    };

    const canvas = el('canvas', { class: 'preview-canvas', style: { cursor: 'crosshair' } });
    const stage = el('div', { class: 'preview-stage preview-stage--checker' }, canvas);
    stage.hidden = true;
    const info = el('p', { class: 'muted' }, 'Open a logo, signature scan, or green-screen image. Click the preview image to sample any background color.');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    const colorPick = colorInput(state.target, ({ color, valid }) => {
      if (valid && color) {
        state.target = formatHex(color).slice(0, 7);
        redraw();
      }
    });
    const modeSel = segmented('rb-preset', [
      ['white', 'White / paper'],
      ['green', 'Green screen'],
      ['blue', 'Blue screen'],
      ['custom', 'Custom / click pixel'],
    ], state.preset, (v) => {
      state.preset = v;
      if (v === 'white') colorPick.set('#ffffff');
      else if (v === 'green') colorPick.set('#00ff00');
      else if (v === 'blue') colorPick.set('#0044ff');
      redraw();
    }, { label: 'Key preset' });

    const tolSlider = slider({ label: 'Color tolerance', min: 2, max: 140, value: state.tolerance, onInput: (v) => { state.tolerance = v; redraw(); } });
    const featSlider = slider({ label: 'Edge softness', min: 0, max: 60, value: state.feather, onInput: (v) => { state.feather = v; redraw(); } });
    const spillBox = checkbox('Reduce color spill on edges (chroma key)', state.despill, (v) => { state.despill = v; redraw(); });

    const saveBtn = button('Download transparent PNG', saveOut, { variant: 'primary', icon: 'download' });
    const sendBtn = button('Send to tool', sendOut, { icon: 'arrowRight' });
    saveBtn.disabled = sendBtn.disabled = true;

    canvas.addEventListener('click', (e) => {
      if (!image) return;
      const r = canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(image.width - 1, Math.floor(((e.clientX - r.left) / r.width) * image.width)));
      const y = Math.max(0, Math.min(image.height - 1, Math.floor(((e.clientY - r.top) / r.height) * image.height)));
      const tmp = document.createElement('canvas');
      tmp.width = 1; tmp.height = 1;
      tmp.getContext('2d').drawImage(image.source ?? image, x, y, 1, 1, 0, 0, 1, 1);
      const px = tmp.getContext('2d').getImageData(0, 0, 1, 1).data;
      const hex = `#${[px[0], px[1], px[2]].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
      state.preset = 'custom';
      colorPick.set(hex);
      redraw();
    });

    function redraw() {
      if (!image) return;
      canvas.width = image.width;
      canvas.height = image.height;
      const ctxC = canvas.getContext('2d');
      ctxC.drawImage(image.source ?? image, 0, 0);
      const imgData = ctxC.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      const ref = parseColor(state.target) || { r: 255, g: 255, b: 255 };
      const tol = state.tolerance;
      const feat = Math.max(1, state.feather);
      let cleared = 0;

      for (let i = 0; i < d.length; i += 4) {
        const dr = d[i] - ref.r;
        const dg = d[i + 1] - ref.g;
        const db = d[i + 2] - ref.b;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist <= tol) {
          d[i + 3] = 0;
          cleared += 1;
        } else if (dist < tol + feat) {
          const factor = (dist - tol) / feat;
          d[i + 3] = Math.round(d[i + 3] * factor);
          if (state.despill && ref.g > ref.r && ref.g > ref.b) {
            d[i + 1] = Math.min(d[i + 1], Math.max(d[i], d[i + 2]));
          }
        }
      }
      ctxC.putImageData(imgData, 0, 0);
      stage.hidden = false;
      saveBtn.disabled = sendBtn.disabled = false;
      const pct = ((cleared / (canvas.width * canvas.height)) * 100).toFixed(1);
      status.textContent = `${pct}% background pixels made transparent.`;
      status.className = 'tool-status is-ok';
    }

    async function open(file) {
      if (!file) return;
      const loaded = await loadImage(file);
      image?.close?.();
      image = loaded;
      fileName = fileStem(file.name);
      redraw();
    }

    async function saveOut() {
      if (!image) return;
      const blob = await encodeCanvas(canvas, { format: 'png', quality: 1 });
      download(blob, `${fileName}-transparent.png`);
    }

    async function sendOut() {
      if (!image) return;
      const blob = await encodeCanvas(canvas, { format: 'png', quality: 1 });
      const { openSendFilesDialog } = await import('../app/chain.js');
      openSendFilesDialog([new File([blob], `${fileName}-transparent.png`, { type: 'image/png' })]);
    }

    const drop = fileDrop({ accept: 'image/*', multiple: false, label: 'Drop an image to remove background', onFiles: ([f]) => open(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Background key settings'),
        modeSel,
        field('Target color', colorPick.el),
        el('div', { class: 'grid-2' }, tolSlider, featSlider),
        spillBox),
      el('div', { class: 'toolbar' }, saveBtn, sendBtn),
      info,
      status,
      stage,
    ));

    if (ctx.files?.[0]) open(ctx.files[0]);
    return () => image?.close?.();
  },
};
