import { el } from '../lib/dom.js';
import { escapeHtml, fileStem } from '../lib/format.js';
import { loadImage } from '../lib/imaging.js';
import { button, checkbox, codeBlock, downloadText, field, fileDrop, segmented, slider, stack } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const CHARSETS = {
  standard: ' .:-=+*#%@',
  dense: ' .,:;i1tfLCG08@',
  blocks: ' ░▒▓█',
};

export default {
  mount(root, ctx) {
    let image = null;
    let fileName = 'ascii';
    const state = { widthCols: 80, charset: 'standard', invert: false, mode: 'text' };

    const widthSlider = slider({ label: 'Characters per line', min: 24, max: 160, value: state.widthCols, onInput: (v) => { state.widthCols = v; render(); } });
    const setSel = segmented('ascii-set', [
      ['standard', 'Standard'],
      ['dense', 'Detailed'],
      ['blocks', 'Unicode blocks'],
    ], state.charset, (v) => { state.charset = v; render(); }, { label: 'Character palette' });
    const invCheck = checkbox('Invert brightness (dark background vs light)', state.invert, (v) => { state.invert = v; render(); });

    const out = codeBlock('');
    out.pre.style.fontSize = '11px';
    out.pre.style.lineHeight = '1.05';
    const saveTxtBtn = button('Download .txt', () => out.pre.textContent && downloadText(out.pre.textContent, `${fileName}-ascii.txt`), { variant: 'primary', icon: 'download' });
    const saveHtmlBtn = button('Download color .html', exportColorHtml, { icon: 'download' });
    const sendBtn = button('Send to tool', () => out.pre.textContent && openSendTextDialog(out.pre.textContent), { icon: 'arrowRight' });
    saveTxtBtn.disabled = saveHtmlBtn.disabled = sendBtn.disabled = true;

    let cachedPixels = null;
    let gridW = 0;
    let gridH = 0;

    function computeGrid() {
      if (!image) return;
      gridW = state.widthCols;
      // Monospace glyphs are roughly twice as tall as wide, so halve vertical rows.
      gridH = Math.max(1, Math.round((image.height / image.width) * gridW * 0.5));
      const c = document.createElement('canvas');
      c.width = gridW; c.height = gridH;
      const g = c.getContext('2d');
      g.drawImage(image.source ?? image, 0, 0, gridW, gridH);
      cachedPixels = g.getImageData(0, 0, gridW, gridH).data;
    }

    function render() {
      if (!image) return;
      computeGrid();
      const ramp = CHARSETS[state.charset] || CHARSETS.standard;
      const lines = [];
      for (let y = 0; y < gridH; y += 1) {
        let line = '';
        for (let x = 0; x < gridW; x += 1) {
          const i = (y * gridW + x) * 4;
          const a = cachedPixels[i + 3] / 255;
          let lum = ((0.299 * cachedPixels[i] + 0.587 * cachedPixels[i + 1] + 0.114 * cachedPixels[i + 2]) / 255) * a;
          if (state.invert) lum = 1 - lum;
          const idx = Math.min(ramp.length - 1, Math.max(0, Math.round(lum * (ramp.length - 1))));
          line += ramp[idx];
        }
        lines.push(line);
      }
      out.pre.textContent = lines.join('\n');
      saveTxtBtn.disabled = saveHtmlBtn.disabled = sendBtn.disabled = false;
    }

    function exportColorHtml() {
      if (!cachedPixels) return;
      const ramp = CHARSETS[state.charset] || CHARSETS.standard;
      const rows = [];
      for (let y = 0; y < gridH; y += 1) {
        let row = '';
        for (let x = 0; x < gridW; x += 1) {
          const i = (y * gridW + x) * 4;
          const r = cachedPixels[i], g = cachedPixels[i + 1], b = cachedPixels[i + 2];
          let lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          if (state.invert) lum = 1 - lum;
          const ch = ramp[Math.min(ramp.length - 1, Math.max(0, Math.round(lum * (ramp.length - 1))))];
          row += `<span style="color:rgb(${r},${g},${b})">${escapeHtml(ch)}</span>`;
        }
        rows.push(row);
      }
      const html = `<!doctype html><html><body style="background:#0a0a0a;margin:24px"><pre style="font:11px/1.05 monospace">${rows.join('\n')}</pre></body></html>`;
      downloadText(html, `${fileName}-ascii.html`, 'text/html;charset=utf-8');
    }

    async function open(file) {
      if (!file) return;
      const loaded = await loadImage(file);
      image?.close?.();
      image = loaded;
      fileName = fileStem(file.name);
      render();
    }

    const drop = fileDrop({ accept: 'image/*', multiple: false, label: 'Drop an image for ASCII conversion', onFiles: ([f]) => open(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'ASCII mapping'),
        widthSlider,
        setSel,
        invCheck),
      el('div', { class: 'toolbar' }, saveTxtBtn, saveHtmlBtn, sendBtn),
      out.el,
    ));

    if (ctx.files?.[0]) open(ctx.files[0]);
    return () => image?.close?.();
  },
};
