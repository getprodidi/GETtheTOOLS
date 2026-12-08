import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { FORMATS, encodeCanvas, loadImage, supportsWebp } from '../lib/imaging.js';
import { button, download, field, fileDrop, numberInput, segmented, select, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    const items = [];
    const state = { direction: 'vertical', align: 'center', gap: 0, bg: 'transparent' };

    const dirSel = segmented('comb-dir', [['vertical', 'Stack vertically'], ['horizontal', 'Side by side']], state.direction, (v) => { state.direction = v; redraw(); }, { label: 'Direction' });
    const alignSel = select([['center', 'Center'], ['start', 'Top / Left'], ['stretch', 'Match size']], state.align, (v) => { state.align = v; redraw(); });
    const gapIn = numberInput(state.gap, { min: 0, max: 200, step: 2, onInput: () => { state.gap = Math.max(0, Number(gapIn.value) || 0); redraw(); } });
    const bgSel = select([['transparent', 'Transparent'], ['#ffffff', 'White'], ['#0a0a0a', 'Black']], state.bg, (v) => { state.bg = v; redraw(); });

    const listSlot = el('div', { class: 'file-list' });
    const canvas = el('canvas', { class: 'preview-canvas' });
    const stage = el('div', { class: 'preview-stage preview-stage--checker' }, canvas);
    stage.hidden = true;
    const meta = el('p', { class: 'muted' }, 'Add two or more images to join them into one picture.');

    const fmts = [['png', 'PNG'], ['jpeg', 'JPEG']];
    if (supportsWebp()) fmts.push(['webp', 'WebP']);
    const fmtSel = select(fmts, 'png');
    const saveBtn = button('Download combined image', saveOut, { variant: 'primary', icon: 'download' });
    const sendBtn = button('Send to tool', sendOut, { icon: 'arrowRight' });
    const clearBtn = button('Clear list', () => { clearItems(); redraw(); });
    saveBtn.disabled = sendBtn.disabled = clearBtn.disabled = true;

    function clearItems() {
      while (items.length) items.pop().bitmap.close();
    }

    function paintList() {
      listSlot.replaceChildren(...items.map((item, idx) => (
        el('div', { class: 'file-row' },
          el('div', { class: 'file-row__name' }, item.file.name),
          el('div', { class: 'file-row__meta' }, `${item.bitmap.width}×${item.bitmap.height} · ${formatBytes(item.file.size)}`),
          el('div', { class: 'row' },
            button('Up', () => {
              if (idx === 0) return;
              [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
              paintList(); redraw();
            }, { size: 'sm', disabled: idx === 0 }),
            button('Down', () => {
              if (idx === items.length - 1) return;
              [items[idx], items[idx + 1]] = [items[idx + 1], items[idx]];
              paintList(); redraw();
            }, { size: 'sm', disabled: idx === items.length - 1 }),
            button('Remove', () => {
              items.splice(idx, 1)[0].bitmap.close();
              paintList(); redraw();
            }, { size: 'sm' })))
      )));
    }

    function redraw() {
      paintList();
      if (!items.length) {
        stage.hidden = true;
        saveBtn.disabled = sendBtn.disabled = clearBtn.disabled = true;
        meta.textContent = 'Add two or more images to join them into one picture.';
        return;
      }

      const horiz = state.direction === 'horizontal';
      const maxW = Math.max(...items.map((x) => x.bitmap.width));
      const maxH = Math.max(...items.map((x) => x.bitmap.height));

      const dims = items.map(({ bitmap }) => {
        if (state.align !== 'stretch') return { w: bitmap.width, h: bitmap.height };
        if (horiz) return { w: Math.round((bitmap.width * maxH) / bitmap.height), h: maxH };
        return { w: maxW, h: Math.round((bitmap.height * maxW) / bitmap.width) };
      });

      const totalGap = state.gap * Math.max(0, items.length - 1);
      const cw = horiz ? dims.reduce((s, d) => s + d.w, 0) + totalGap : Math.max(...dims.map((d) => d.w));
      const ch = horiz ? Math.max(...dims.map((d) => d.h)) : dims.reduce((s, d) => s + d.h, 0) + totalGap;

      canvas.width = Math.max(1, cw);
      canvas.height = Math.max(1, ch);
      const c = canvas.getContext('2d');
      c.clearRect(0, 0, canvas.width, canvas.height);
      if (state.bg !== 'transparent') {
        c.fillStyle = state.bg;
        c.fillRect(0, 0, canvas.width, canvas.height);
      }

      let cursor = 0;
      items.forEach(({ bitmap }, idx) => {
        const { w, h } = dims[idx];
        const dx = horiz ? cursor : state.align === 'center' ? Math.round((cw - w) / 2) : 0;
        const dy = horiz ? (state.align === 'center' ? Math.round((ch - h) / 2) : 0) : cursor;
        c.drawImage(bitmap.source ?? bitmap, dx, dy, w, h);
        cursor += (horiz ? w : h) + state.gap;
      });

      stage.hidden = false;
      saveBtn.disabled = sendBtn.disabled = clearBtn.disabled = false;
      meta.textContent = `${items.length} images combined -> ${canvas.width} × ${canvas.height} px.`;
    }

    async function addFiles(files) {
      for (const file of files) {
        const bitmap = await loadImage(file);
        items.push({ file, bitmap });
      }
      redraw();
    }

    async function saveOut() {
      const fmt = fmtSel.value;
      const blob = await encodeCanvas(canvas, { format: fmt, quality: 0.92 });
      download(blob, `${fileStem(items[0]?.file.name || 'combined')}-combined.${FORMATS[fmt].ext}`);
    }

    async function sendOut() {
      const fmt = fmtSel.value;
      const blob = await encodeCanvas(canvas, { format: fmt, quality: 0.92 });
      const { openSendFilesDialog } = await import('../app/chain.js');
      openSendFilesDialog([new File([blob], `combined.${FORMATS[fmt].ext}`, { type: blob.type })]);
    }

    const drop = fileDrop({ accept: 'image/*', multiple: true, label: 'Drop images to stitch together', onFiles: addFiles });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Layout options'),
        dirSel,
        el('div', { class: 'grid-3' }, field('Alignment', alignSel), field('Gap (px)', gapIn), field('Background', bgSel))),
      listSlot,
      el('div', { class: 'toolbar' }, field('Format', fmtSel), saveBtn, sendBtn, clearBtn),
      meta,
      stage,
    ));

    if (ctx.files?.length) addFiles(ctx.files);
    return () => clearItems();
  },
};
