import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { encodeAnimatedGif } from '../lib/gif.js';
import { loadImage } from '../lib/imaging.js';
import { busy, button, checkbox, download, field, fileDrop, numberInput, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    const items = [];
    const state = { delayMs: 250, maxDim: 480, loopForever: true };

    const delayIn = numberInput(state.delayMs, { min: 40, max: 5000, step: 20, onInput: () => { state.delayMs = Math.max(40, Number(delayIn.value) || 250); } });
    const maxDimIn = numberInput(state.maxDim, { min: 64, max: 1200, step: 32, onInput: () => { state.maxDim = Math.max(64, Number(maxDimIn.value) || 480); } });
    const loopCheck = checkbox('Loop GIF continuously', state.loopForever, (v) => { state.loopForever = v; });

    const listSlot = el('div', { class: 'file-list' });
    const previewImg = el('img', { alt: 'Animated GIF preview', style: { maxWidth: '100%', maxHeight: '320px', objectFit: 'contain' } });
    const stage = el('div', { class: 'preview-stage preview-stage--checker' }, previewImg);
    stage.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    const makeBtn = button('Create animated GIF', buildGif, { variant: 'primary', icon: 'download' });
    const clearBtn = button('Clear frames', () => { clearItems(); paintList(); stage.hidden = true; makeBtn.disabled = clearBtn.disabled = true; });
    makeBtn.disabled = clearBtn.disabled = true;
    let lastPreviewUrl = '';

    function clearItems() {
      while (items.length) items.pop().bitmap.close();
      if (lastPreviewUrl) { URL.revokeObjectURL(lastPreviewUrl); lastPreviewUrl = ''; }
    }

    function paintList() {
      listSlot.replaceChildren(...items.map((item, idx) => (
        el('div', { class: 'file-row' },
          el('div', { class: 'file-row__name' }, `${idx + 1}. ${item.file.name}`),
          el('div', { class: 'file-row__meta' }, `${item.bitmap.width}×${item.bitmap.height} · ${formatBytes(item.file.size)}`),
          el('div', { class: 'row' },
            button('Up', () => {
              if (idx === 0) return;
              [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
              paintList();
            }, { size: 'sm', disabled: idx === 0 }),
            button('Remove', () => {
              items.splice(idx, 1)[0].bitmap.close();
              paintList();
              makeBtn.disabled = clearBtn.disabled = !items.length;
            }, { size: 'sm' })))
      )));
    }

    async function addFiles(files) {
      for (const file of files) {
        const bitmap = await loadImage(file);
        items.push({ file, bitmap });
      }
      paintList();
      makeBtn.disabled = clearBtn.disabled = !items.length;
    }

    async function buildGif() {
      if (!items.length) return;
      await busy(makeBtn, async () => {
        const first = items[0].bitmap;
        const scale = Math.min(1, state.maxDim / Math.max(first.width, first.height));
        const width = Math.max(1, Math.round(first.width * scale));
        const height = Math.max(1, Math.round(first.height * scale));
        const c = document.createElement('canvas');
        c.width = width; c.height = height;
        const ctxC = c.getContext('2d', { willReadFrequently: true });

        const frames = items.map(({ bitmap }) => {
          ctxC.clearRect(0, 0, width, height);
          const s = Math.min(width / bitmap.width, height / bitmap.height);
          const dw = Math.round(bitmap.width * s);
          const dh = Math.round(bitmap.height * s);
          ctxC.drawImage(bitmap.source ?? bitmap, Math.round((width - dw) / 2), Math.round((height - dh) / 2), dw, dh);
          return { rgba: ctxC.getImageData(0, 0, width, height).data.slice(), delayMs: state.delayMs };
        });

        const gifBytes = encodeAnimatedGif(frames, { width, height, delayMs: state.delayMs, loop: state.loopForever ? 0 : -1 });
        const blob = new Blob([gifBytes], { type: 'image/gif' });
        if (lastPreviewUrl) URL.revokeObjectURL(lastPreviewUrl);
        lastPreviewUrl = URL.createObjectURL(blob);
        previewImg.src = lastPreviewUrl;
        stage.hidden = false;
        download(blob, 'animation.gif');
        status.textContent = `Built ${frames.length}-frame GIF (${width}×${height} px, ${formatBytes(blob.size)}).`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = fileDrop({ accept: 'image/*', multiple: true, label: 'Drop images in frame order', onFiles: addFiles });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Animation settings'),
        el('div', { class: 'grid-2' }, field('Frame delay (ms)', delayIn), field('Max side (px)', maxDimIn)),
        loopCheck),
      listSlot,
      el('div', { class: 'toolbar' }, makeBtn, clearBtn),
      status,
      stage,
    ));

    if (ctx.files?.length) addFiles(ctx.files);
    return () => clearItems();
  },
};
