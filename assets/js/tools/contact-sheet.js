import { el } from '../lib/dom.js';
import { FORMATS, encodeCanvas, loadImage, supportsWebp } from '../lib/imaging.js';
import { button, checkbox, download, field, fileDrop, numberInput, select, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    const items = [];
    const state = { cols: 4, thumbWidth: 280, padding: 16, darkSheet: false, showNames: true };

    const colsIn = numberInput(state.cols, { min: 1, max: 10, step: 1, onInput: () => { state.cols = Math.max(1, Math.min(10, Number(colsIn.value) || 4)); redraw(); } });
    const widthIn = numberInput(state.thumbWidth, { min: 120, max: 640, step: 20, onInput: () => { state.thumbWidth = Math.max(80, Number(widthIn.value) || 280); redraw(); } });
    const padIn = numberInput(state.padding, { min: 0, max: 60, step: 4, onInput: () => { state.padding = Math.max(0, Number(padIn.value) || 0); redraw(); } });
    const darkCheck = checkbox('Dark background sheet', state.darkSheet, (v) => { state.darkSheet = v; redraw(); });
    const nameCheck = checkbox('Print file names below thumbnails', state.showNames, (v) => { state.showNames = v; redraw(); });

    const canvas = el('canvas', { class: 'preview-canvas' });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    stage.hidden = true;
    const meta = el('p', { class: 'muted' }, 'Drop multiple photos or screenshots to lay out a captioned contact sheet.');

    const fmts = [['png', 'PNG'], ['jpeg', 'JPEG']];
    if (supportsWebp()) fmts.push(['webp', 'WebP']);
    const fmtSel = select(fmts, 'png');
    const saveBtn = button('Download contact sheet', saveOut, { variant: 'primary', icon: 'download' });
    const clearBtn = button('Clear images', () => { clearItems(); redraw(); });
    saveBtn.disabled = clearBtn.disabled = true;

    function clearItems() {
      while (items.length) items.pop().bitmap.close();
    }

    function redraw() {
      if (!items.length) {
        stage.hidden = true;
        saveBtn.disabled = clearBtn.disabled = true;
        meta.textContent = 'Drop multiple photos or screenshots to lay out a captioned contact sheet.';
        return;
      }
      const cols = state.cols;
      const rows = Math.ceil(items.length / cols);
      const cellW = state.thumbWidth;
      const cellH = Math.round(cellW * 0.75);
      const captionH = state.showNames ? 26 : 0;
      const pad = state.padding;

      canvas.width = pad + cols * (cellW + pad);
      canvas.height = pad + rows * (cellH + captionH + pad);
      const c = canvas.getContext('2d');
      c.fillStyle = state.darkSheet ? '#0f0f10' : '#ffffff';
      c.fillRect(0, 0, canvas.width, canvas.height);

      items.forEach(({ file, bitmap }, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = pad + col * (cellW + pad);
        const y = pad + row * (cellH + captionH + pad);

        c.fillStyle = state.darkSheet ? '#1c1c1e' : '#f4f4f5';
        c.fillRect(x, y, cellW, cellH);

        const scale = Math.min(cellW / bitmap.width, cellH / bitmap.height);
        const dw = Math.round(bitmap.width * scale);
        const dh = Math.round(bitmap.height * scale);
        c.drawImage(bitmap.source ?? bitmap, x + Math.round((cellW - dw) / 2), y + Math.round((cellH - dh) / 2), dw, dh);

        if (state.showNames) {
          c.fillStyle = state.darkSheet ? '#e4e4e7' : '#27272a';
          c.font = '12px monospace';
          c.textBaseline = 'middle';
          const label = file.name.length > 32 ? `${file.name.slice(0, 29)}...` : file.name;
          c.fillText(label, x + 2, y + cellH + 14);
        }
      });

      stage.hidden = false;
      saveBtn.disabled = clearBtn.disabled = false;
      meta.textContent = `${items.length} thumbnails in ${cols} × ${rows} grid (${canvas.width} × ${canvas.height} px).`;
    }

    async function addFiles(files) {
      for (const file of files) items.push({ file, bitmap: await loadImage(file) });
      redraw();
    }

    async function saveOut() {
      const fmt = fmtSel.value;
      const blob = await encodeCanvas(canvas, { format: fmt, quality: 0.92 });
      download(blob, `contact-sheet.${FORMATS[fmt].ext}`);
    }

    const drop = fileDrop({ accept: 'image/*', multiple: true, label: 'Drop images for contact sheet', onFiles: addFiles });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Grid setup'),
        el('div', { class: 'grid-3' }, field('Columns', colsIn), field('Cell width (px)', widthIn), field('Spacing (px)', padIn)),
        el('div', { class: 'grid-2' }, darkCheck, nameCheck)),
      el('div', { class: 'toolbar' }, field('Format', fmtSel), saveBtn, clearBtn),
      meta,
      stage,
    ));

    if (ctx.files?.length) addFiles(ctx.files);
    return () => clearItems();
  },
};
