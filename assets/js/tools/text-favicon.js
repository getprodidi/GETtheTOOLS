import { el } from '../lib/dom.js';
import { formatHex, inkFor } from '../lib/color.js';
import { canvasToBlob } from '../lib/imaging.js';
import { buildIcoFromPngs } from '../lib/text-extra.js';
import { busy, button, codeBlock, colorInput, download, downloadText, field, select, slider, stack, textInput } from '../ui.js';

export default {
  mount(root) {
    const state = { glyph: 'A', bg: '#111111', fg: '#ffffff', radius: 22, shape: 'rounded', sizePct: 58, weight: '700' };

    const glyphIn = textInput(state.glyph, { maxLength: 4, onInput: () => { state.glyph = (glyphIn.value || 'A').slice(0, 4); render(); }, 'aria-label': 'Letter or monogram' });
    const bgPick = colorInput(state.bg, ({ color, valid }) => {
      if (valid && color) {
        state.bg = formatHex(color).slice(0, 7);
        state.fg = inkFor(state.bg);
        fgPick.set(state.fg);
        render();
      }
    });
    const fgPick = colorInput(state.fg, ({ color, valid }) => { if (valid && color) { state.fg = formatHex(color).slice(0, 7); render(); } });
    const shapeSel = select([['rounded', 'Rounded square'], ['circle', 'Circle'], ['square', 'Square']], state.shape, (v) => { state.shape = v; radSlider.hidden = v !== 'rounded'; render(); });
    const radSlider = slider({ label: 'Corner radius', min: 4, max: 45, value: state.radius, format: (v) => `${v}%`, onInput: (v) => { state.radius = v; render(); } });
    const scaleSlider = slider({ label: 'Glyph scale', min: 35, max: 85, value: state.sizePct, format: (v) => `${v}%`, onInput: (v) => { state.sizePct = v; render(); } });
    const weightSel = select([['500', 'Medium'], ['700', 'Bold'], ['900', 'Black']], state.weight, (v) => { state.weight = v; render(); });

    const canvas = el('canvas', { class: 'preview-canvas', width: 256, height: 256, style: { width: '128px', height: '128px' } });
    const stage = el('div', { class: 'preview-stage preview-stage--checker' }, canvas);
    const out = codeBlock('');

    const icoBtn = button('Download favicon.ico', exportIco, { variant: 'primary', icon: 'download' });
    const pngBtn = button('Download 256px PNG', async () => download(await canvasToBlob(canvas, 'image/png', 1), 'favicon-256.png'), { icon: 'download' });
    const svgBtn = button('Download SVG favicon', () => downloadText(buildSvg(), 'favicon.svg', 'image/svg+xml;charset=utf-8'), { icon: 'download' });

    function drawAt(size) {
      const c = size === 256 ? canvas : document.createElement('canvas');
      c.width = size; c.height = size;
      const ctxC = c.getContext('2d');
      ctxC.clearRect(0, 0, size, size);
      ctxC.beginPath();
      if (state.shape === 'circle') ctxC.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      else if (state.shape === 'rounded') ctxC.roundRect(0, 0, size, size, (size * state.radius) / 100);
      else ctxC.rect(0, 0, size, size);
      ctxC.fillStyle = state.bg;
      ctxC.fill();

      const fontSize = Math.round((size * state.sizePct) / 100);
      ctxC.fillStyle = state.fg;
      ctxC.font = `${state.weight} ${fontSize}px sans-serif`;
      ctxC.textAlign = 'center';
      ctxC.textBaseline = 'central';
      ctxC.fillText(state.glyph, size / 2, size / 2);
      return c;
    }

    function buildSvg() {
      const rx = state.shape === 'circle' ? 32 : state.shape === 'rounded' ? Math.round((64 * state.radius) / 100) : 0;
      const fs = Math.round((64 * state.sizePct) / 100);
      const safe = state.glyph.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${rx}" fill="${state.bg}"/><text x="32" y="34" dominant-baseline="central" text-anchor="middle" fill="${state.fg}" font-family="sans-serif" font-weight="${state.weight}" font-size="${fs}">${safe}</text></svg>`;
    }

    function render() {
      drawAt(256);
      out.pre.textContent = `<!-- HTML head snippet -->\n<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n<link rel="icon" href="/favicon.ico" sizes="any">\n\n${buildSvg()}`;
    }

    async function exportIco() {
      await busy(icoBtn, async () => {
        const sizes = [16, 32, 48];
        const pngs = [];
        for (const s of sizes) {
          const blob = await canvasToBlob(drawAt(s), 'image/png', 1);
          pngs.push({ size: s, bytes: new Uint8Array(await blob.arrayBuffer()) });
        }
        download(new Blob([buildIcoFromPngs(pngs)], { type: 'image/x-icon' }), 'favicon.ico');
      });
    }

    root.append(stack(
      stage,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Favicon artwork'),
        el('div', { class: 'grid-3' }, field('Letters / Icon', glyphIn), field('Shape', shapeSel), field('Font weight', weightSel)),
        el('div', { class: 'grid-2' }, field('Background', bgPick.el), field('Foreground', fgPick.el)),
        el('div', { class: 'grid-2' }, radSlider, scaleSlider)),
      el('div', { class: 'toolbar' }, icoBtn, pngBtn, svgBtn),
      out.el,
    ));
    render();
  },
};
