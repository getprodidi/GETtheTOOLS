import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { canvasToBlob, loadImage } from '../lib/imaging.js';
import { button, codeBlock, download, downloadText, field, fileDrop, numberInput, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    const items = [];
    const state = { cols: 4, padding: 4 };

    const colsIn = numberInput(state.cols, { min: 1, max: 32, step: 1, onInput: () => { state.cols = Math.max(1, Math.min(32, Number(colsIn.value) || 4)); redraw(); } });
    const padIn = numberInput(state.padding, { min: 0, max: 40, step: 1, onInput: () => { state.padding = Math.max(0, Number(padIn.value) || 0); redraw(); } });

    const canvas = el('canvas', { class: 'preview-canvas' });
    const stage = el('div', { class: 'preview-stage preview-stage--checker' }, canvas);
    stage.hidden = true;
    const out = codeBlock('');
    let manifestJson = '';
    let cssText = '';

    const pngBtn = button('Download sprite PNG', async () => {
      if (!items.length) return;
      const blob = await canvasToBlob(canvas, 'image/png', 1);
      download(blob, 'spritesheet.png');
    }, { variant: 'primary', icon: 'download' });
    const jsonBtn = button('Download JSON map', () => manifestJson && downloadText(manifestJson, 'spritesheet.json', 'application/json'), { icon: 'download' });
    const cssBtn = button('Download CSS', () => cssText && downloadText(cssText, 'spritesheet.css', 'text/css'), { icon: 'download' });
    const clearBtn = button('Clear', () => { clearItems(); redraw(); });
    pngBtn.disabled = jsonBtn.disabled = cssBtn.disabled = clearBtn.disabled = true;

    function clearItems() {
      while (items.length) items.pop().bitmap.close();
    }

    function redraw() {
      if (!items.length) {
        stage.hidden = true;
        out.pre.textContent = '';
        manifestJson = cssText = '';
        pngBtn.disabled = jsonBtn.disabled = cssBtn.disabled = clearBtn.disabled = true;
        return;
      }

      const cellW = Math.max(...items.map((x) => x.bitmap.width));
      const cellH = Math.max(...items.map((x) => x.bitmap.height));
      const cols = state.cols;
      const rows = Math.ceil(items.length / cols);
      const pad = state.padding;

      canvas.width = pad + cols * (cellW + pad);
      canvas.height = pad + rows * (cellH + pad);
      const c = canvas.getContext('2d');
      c.clearRect(0, 0, canvas.width, canvas.height);

      const frames = {};
      const cssRules = [`.sprite { display: inline-block; background-image: url("spritesheet.png"); background-repeat: no-repeat; }`];

      items.forEach(({ file, bitmap }, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = pad + col * (cellW + pad);
        const y = pad + row * (cellH + pad);
        c.drawImage(bitmap.source ?? bitmap, x, y);
        const key = fileStem(file.name).replace(/[^a-zA-Z0-9_-]/g, '-');
        frames[key] = { x, y, width: bitmap.width, height: bitmap.height };
        cssRules.push(`.sprite--${key} { width: ${bitmap.width}px; height: ${bitmap.height}px; background-position: -${x}px -${y}px; }`);
      });

      manifestJson = JSON.stringify({ meta: { width: canvas.width, height: canvas.height }, frames }, null, 2);
      cssText = cssRules.join('\n');
      out.pre.textContent = `${cssText}\n\n/* JSON map */\n${manifestJson}`;
      stage.hidden = false;
      pngBtn.disabled = jsonBtn.disabled = cssBtn.disabled = clearBtn.disabled = false;
    }

    async function addFiles(files) {
      for (const file of files) items.push({ file, bitmap: await loadImage(file) });
      redraw();
    }

    const drop = fileDrop({ accept: 'image/*', multiple: true, label: 'Drop icon or animation frame PNGs', onFiles: addFiles });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Sprite sheet grid'),
        el('div', { class: 'grid-2' }, field('Columns', colsIn), field('Cell padding (px)', padIn))),
      el('div', { class: 'toolbar' }, pngBtn, jsonBtn, cssBtn, clearBtn),
      stage,
      out.el,
    ));

    if (ctx.files?.length) addFiles(ctx.files);
    return () => clearItems();
  },
};
