import { encodeCode128B, encodeEan13 } from '../lib/barcode.js';
import { contrastRatio, formatHex, parseColor } from '../lib/color.js';
import { el } from '../lib/dom.js';
import { escapeHtml as esc } from '../lib/format.js';
import { canvasToBlob } from '../lib/imaging.js';
import { button, checkbox, colorInput, download, downloadText, field, notice, segmented, slider, stack, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    const state = {
      format: 'code128',
      value: ctx.text?.trim().split('\n')[0] || 'GETTHETOOLS-2026',
      barWidth: 2,
      barHeight: 96,
      showLabel: true,
      fg: '#000000',
      bg: '#ffffff',
    };
    let fgColor = parseColor(state.fg);
    let bgColor = parseColor(state.bg);
    let lastSvg = '';

    const valIn = textInput(state.value, { class: 'input input--mono', placeholder: 'Enter barcode text', onInput: render, 'aria-label': 'Barcode content' });
    const barWSlider = slider({ label: 'Bar width', min: 1, max: 4, step: 1, value: state.barWidth, format: (v) => `${v} px`, onInput: (v) => { state.barWidth = v; render(); } });
    const barHSlider = slider({ label: 'Bar height', min: 48, max: 160, step: 8, value: state.barHeight, format: (v) => `${v} px`, onInput: (v) => { state.barHeight = v; render(); } });
    const labelCheck = checkbox('Show human-readable label', state.showLabel, (on) => { state.showLabel = on; render(); });

    const fgPick = colorInput(state.fg, ({ color, valid }) => {
      fgColor = valid ? color : null;
      if (valid && color) state.fg = formatHex({ ...color, a: 1 });
      render();
    });
    const bgPick = colorInput(state.bg, ({ color, valid }) => {
      bgColor = valid ? color : null;
      if (valid && color) state.bg = formatHex({ ...color, a: 1 });
      render();
    });

    const fmtSeg = segmented('barcode-fmt', [['code128', 'Code 128B'], ['ean13', 'EAN-13']], state.format, (f) => {
      state.format = f;
      if (f === 'ean13' && !/^\d{12,13}$/.test(valIn.value.trim())) valIn.value = '590123412345';
      else if (f === 'code128' && valIn.value === '590123412345') valIn.value = 'GETTHETOOLS-2026';
      render();
    }, { label: 'Symbology' });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const warnSlot = el('div');
    const canvas = el('canvas', { 'aria-label': 'Generated barcode preview' });
    const previewBox = el('div', { class: 'qr' }, canvas);
    const pngBtn = button('Download PNG', savePng, { variant: 'primary', icon: 'download' });
    const svgBtn = button('Download SVG', saveSvg, { icon: 'download' });

    function render() {
      warnSlot.replaceChildren();
      lastSvg = '';
      const setOk = (ok) => {
        previewBox.hidden = !ok;
        pngBtn.disabled = !ok;
        svgBtn.disabled = !ok;
      };
      if (!fgColor || !bgColor) {
        status.textContent = 'Enter valid foreground and background colors.';
        status.className = 'tool-status is-error';
        setOk(false);
        return;
      }

      let encoded;
      try {
        encoded = state.format === 'ean13' ? encodeEan13(valIn.value) : encodeCode128B(valIn.value);
      } catch (err) {
        status.textContent = err.message;
        status.className = 'tool-status is-error';
        setOk(false);
        return;
      }

      const ratio = contrastRatio(fgColor, bgColor);
      if (ratio < 3) {
        warnSlot.replaceChildren(notice(`Low contrast (${ratio.toFixed(1)}:1). Scanners read dark bars on light backgrounds best.`, 'warn'));
      }

      const quiet = 10;
      const bw = state.barWidth;
      const bh = state.barHeight;
      const labelPad = state.showLabel ? 22 : 0;
      const totalW = encoded.bits.length * bw + quiet * 2 * bw;
      const totalH = bh + quiet * 2 + labelPad;

      canvas.width = totalW;
      canvas.height = totalH;
      const ctx2d = canvas.getContext('2d');
      ctx2d.fillStyle = state.bg;
      ctx2d.fillRect(0, 0, totalW, totalH);
      ctx2d.fillStyle = state.fg;

      const rects = [];
      let x = quiet * bw;
      for (let i = 0; i < encoded.bits.length;) {
        if (encoded.bits[i] === '1') {
          let j = i;
          while (j < encoded.bits.length && encoded.bits[j] === '1') j += 1;
          const runW = (j - i) * bw;
          ctx2d.fillRect(x, quiet, runW, bh);
          rects.push(`<rect x="${x}" y="${quiet}" width="${runW}" height="${bh}"/>`);
          x += runW;
          i = j;
        } else {
          x += bw;
          i += 1;
        }
      }

      if (state.showLabel) {
        ctx2d.font = '14px monospace';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'top';
        ctx2d.fillText(encoded.text, totalW / 2, quiet + bh + 4);
      }

      const labelXml = state.showLabel
        ? `<text x="${totalW / 2}" y="${quiet + bh + 16}" font-family="monospace" font-size="14" text-anchor="middle" fill="${state.fg}">${esc(encoded.text)}</text>`
        : '';
      lastSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" shape-rendering="crispEdges"><rect width="${totalW}" height="${totalH}" fill="${state.bg}"/><g fill="${state.fg}">${rects.join('')}</g>${labelXml}</svg>`;

      status.textContent = `${state.format === 'ean13' ? `EAN-13 (${encoded.text})` : `Code 128B (${encoded.text.length} chars)`} · ${totalW} × ${totalH} px`;
      status.className = 'tool-status';
      setOk(true);
    }

    async function savePng() {
      const blob = await canvasToBlob(canvas, 'image/png');
      download(blob, `barcode-${state.format}.png`);
    }

    function saveSvg() {
      if (lastSvg) downloadText(lastSvg, `barcode-${state.format}.svg`, 'image/svg+xml;charset=utf-8');
    }

    root.append(stack(
      fmtSeg,
      field('Content', valIn),
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Appearance'),
        barWSlider,
        barHSlider,
        el('div', { class: 'grid-2' }, field('Bar color', fgPick.el), field('Background color', bgPick.el)),
        labelCheck),
      warnSlot,
      previewBox,
      el('div', { class: 'toolbar' }, pngBtn, svgBtn),
      status,
    ));
    render();
  },
};
