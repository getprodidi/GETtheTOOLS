import { el } from '../lib/dom.js';
import { formatHex, inkFor } from '../lib/color.js';
import { FORMATS, encodeCanvas, supportsWebp } from '../lib/imaging.js';
import { button, checkbox, colorInput, download, downloadText, field, numberInput, select, stack, textInput } from '../ui.js';

export default {
  mount(root) {
    const state = { width: 800, height: 450, bg: '#262626', fg: '#f5f5f5', text: '', grid: true };

    const wIn = numberInput(state.width, { min: 16, max: 4096, step: 1, onInput: () => { state.width = Math.max(16, Math.min(4096, Number(wIn.value) || 800)); render(); } });
    const hIn = numberInput(state.height, { min: 16, max: 4096, step: 1, onInput: () => { state.height = Math.max(16, Math.min(4096, Number(hIn.value) || 450)); render(); } });
    const txtIn = textInput('', { placeholder: 'Leave empty to use "width x height"', onInput: () => { state.text = txtIn.value; render(); }, 'aria-label': 'Overlay label' });
    const bgPick = colorInput(state.bg, ({ color, valid }) => {
      if (valid && color) {
        state.bg = formatHex(color).slice(0, 7);
        state.fg = inkFor(state.bg);
        fgPick.set(state.fg);
        render();
      }
    });
    const fgPick = colorInput(state.fg, ({ color, valid }) => { if (valid && color) { state.fg = formatHex(color).slice(0, 7); render(); } });
    const gridCheck = checkbox('Draw subtle layout crosshairs', state.grid, (v) => { state.grid = v; render(); });

    const canvas = el('canvas', { class: 'preview-canvas' });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    const fmts = [['png', 'PNG'], ['jpeg', 'JPEG']];
    if (supportsWebp()) fmts.push(['webp', 'WebP']);
    fmts.push(['svg', 'SVG']);
    const fmtSel = select(fmts, 'png');
    const saveBtn = button('Download placeholder', saveOut, { variant: 'primary', icon: 'download' });

    function labelText() {
      return state.text.trim() || `${state.width} × ${state.height}`;
    }

    function render() {
      canvas.width = state.width;
      canvas.height = state.height;
      const c = canvas.getContext('2d');
      c.fillStyle = state.bg;
      c.fillRect(0, 0, state.width, state.height);

      if (state.grid) {
        c.strokeStyle = 'rgba(255,255,255,0.12)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(0, 0); c.lineTo(state.width, state.height);
        c.moveTo(state.width, 0); c.lineTo(0, state.height);
        c.stroke();
        c.strokeRect(0.5, 0.5, state.width - 1, state.height - 1);
      }

      const fontSize = Math.max(14, Math.min(72, Math.round(Math.min(state.width, state.height) * 0.14)));
      c.fillStyle = state.fg;
      c.font = `600 ${fontSize}px sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(labelText(), state.width / 2, state.height / 2);
    }

    async function saveOut() {
      const fmt = fmtSel.value;
      const name = `placeholder-${state.width}x${state.height}.${fmt === 'svg' ? 'svg' : FORMATS[fmt].ext}`;
      if (fmt === 'svg') {
        const fontSize = Math.max(14, Math.min(72, Math.round(Math.min(state.width, state.height) * 0.14)));
        const safeText = labelText().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${state.width}" height="${state.height}" viewBox="0 0 ${state.width} ${state.height}"><rect width="100%" height="100%" fill="${state.bg}"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="${state.fg}" font-family="sans-serif" font-weight="600" font-size="${fontSize}">${safeText}</text></svg>`;
        downloadText(svg, name, 'image/svg+xml;charset=utf-8');
        return;
      }
      const blob = await encodeCanvas(canvas, { format: fmt, quality: 0.9 });
      download(blob, name);
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Dimensions and style'),
        el('div', { class: 'grid-2' }, field('Width (px)', wIn), field('Height (px)', hIn)),
        el('div', { class: 'grid-2' }, field('Background', bgPick.el), field('Text color', fgPick.el)),
        field('Custom caption', txtIn),
        gridCheck,
        el('div', { class: 'toolbar' },
          button('16:9 (1280×720)', () => { wIn.value = state.width = 1280; hIn.value = state.height = 720; render(); }, { size: 'sm' }),
          button('1:1 (600×600)', () => { wIn.value = state.width = 600; hIn.value = state.height = 600; render(); }, { size: 'sm' }),
          button('4:3 (800×600)', () => { wIn.value = state.width = 800; hIn.value = state.height = 600; render(); }, { size: 'sm' }))),
      el('div', { class: 'toolbar' }, field('Format', fmtSel), saveBtn),
      stage,
    ));
    render();
  },
};
