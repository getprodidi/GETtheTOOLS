import { el } from '../lib/dom.js';
import { contrastRatio, formatHex, parseColor } from '../lib/color.js';
import { clamp, fileStem } from '../lib/format.js';
import { canvasToBlob } from '../lib/imaging.js';
import { loadScript } from '../lib/vendor.js';
import { button, colorInput, download, downloadText, field, notice, openTextButton, segmented, slider, stack, textarea } from '../ui.js';

const SAMPLE = 'https://getthetools.local/';

export default {
  mount(root, ctx) {
    const state = { ec: 'M', size: 320, quiet: 4, fg: '#000000', bg: '#ffffff' };
    let fgColor = parseColor(state.fg);
    let bgColor = parseColor(state.bg);
    let lastSvg = '';
    let lastQr = null;
    let ready = false;

    const input = textarea({
      value: '', rows: 4, placeholder: 'Enter text, a web address, or Wi-Fi details',
      onInput: render, 'aria-label': 'Content for QR code',
    });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const warnSlot = el('div');
    const canvas = el('canvas', { 'aria-label': 'Generated QR code' });
    const qrBox = el('div', { class: 'qr' }, canvas);
    const pngBtn = button('Download PNG', savePng, { variant: 'primary', icon: 'download' });
    const svgBtn = button('Download SVG', saveSvg, { icon: 'download' });

    const fgInput = colorInput(state.fg, ({ color, valid }) => {
      fgColor = valid ? color : null;
      if (valid && color) state.fg = formatHex({ ...color, a: 1 });
      render();
    });
    const bgInput = colorInput(state.bg, ({ color, valid }) => {
      bgColor = valid ? color : null;
      if (valid && color) state.bg = formatHex({ ...color, a: 1 });
      render();
    });

    function buildSvg(qr, quiet, size, fg, bg) {
      const count = qr.getModuleCount();
      const total = count + quiet * 2;
      const paths = [];
      for (let r = 0; r < count; r += 1) {
        for (let c = 0; c < count; c += 1) {
          if (qr.isDark(r, c)) paths.push(`M${c + quiet} ${r + quiet}h1v1h-1z`);
        }
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${bg}"/><path d="${paths.join('')}" fill="${fg}"/></svg>`;
    }

    function paintCanvas(qr, quiet, size, fg, bg) {
      const count = qr.getModuleCount();
      const total = count + quiet * 2;
      const cell = size / total;
      canvas.width = size;
      canvas.height = size;
      const ctx2d = canvas.getContext('2d');
      ctx2d.fillStyle = bg;
      ctx2d.fillRect(0, 0, size, size);
      ctx2d.fillStyle = fg;
      for (let r = 0; r < count; r += 1) {
        const y0 = Math.round((r + quiet) * cell);
        const y1 = Math.round((r + quiet + 1) * cell);
        for (let c = 0; c < count; c += 1) {
          if (!qr.isDark(r, c)) continue;
          const x0 = Math.round((c + quiet) * cell);
          const x1 = Math.round((c + quiet + 1) * cell);
          ctx2d.fillRect(x0, y0, x1 - x0, y1 - y0);
        }
      }
    }

    function render() {
      warnSlot.replaceChildren();
      lastSvg = '';
      lastQr = null;
      const setReady = (ok) => {
        qrBox.hidden = !ok;
        pngBtn.disabled = !ok;
        svgBtn.disabled = !ok;
      };

      if (!ready) {
        setReady(false);
        return;
      }
      const value = input.value;
      if (!value) {
        status.textContent = 'Enter text or a URL to generate a QR code.';
        status.className = 'tool-status';
        setReady(false);
        return;
      }
      if (!fgColor || !bgColor) {
        status.textContent = 'Enter valid colors for both foreground and background.';
        status.className = 'tool-status is-error';
        setReady(false);
        return;
      }

      try {
        globalThis.qrcode.stringToBytes = globalThis.qrcode.stringToBytesFuncs['UTF-8'];
        const qr = globalThis.qrcode(0, state.ec);
        qr.addData(value, 'Byte');
        qr.make();
        lastQr = qr;
        paintCanvas(qr, state.quiet, state.size, state.fg, state.bg);
        lastSvg = buildSvg(qr, state.quiet, state.size, state.fg, state.bg);
        const modules = qr.getModuleCount();
        status.textContent = `${modules} × ${modules} modules.`;
        status.className = 'tool-status';
        setReady(true);
        if (contrastRatio(fgColor, bgColor) < 3) {
          warnSlot.append(notice('Contrast between the code and background is low. Cameras may fail to scan it.', 'warn'));
        }
      } catch {
        status.textContent = 'This text is too long for a QR code at the selected error correction level.';
        status.className = 'tool-status is-error';
        setReady(false);
      }
    }

    async function savePng() {
      if (!lastQr) return;
      const blob = await canvasToBlob(canvas, 'image/png');
      const name = `${fileStem(input.value.slice(0, 24).replace(/[^\w-]+/g, '-') || 'qr-code') || 'qr-code'}.png`;
      download(blob, name);
    }

    function saveSvg() {
      if (!lastSvg) return;
      downloadText(lastSvg, 'qr-code.svg', 'image/svg+xml;charset=utf-8');
    }

    const sizeSlider = slider({
      label: 'Size', min: 128, max: 1024, step: 32, value: state.size,
      format: (v) => `${v} px`,
      onInput: (v) => { state.size = clamp(v, 128, 1024); render(); },
    });
    const quietSlider = slider({
      label: 'Margin (modules)', min: 0, max: 8, step: 1, value: state.quiet,
      format: (v) => `${v}`,
      onInput: (v) => { state.quiet = clamp(v, 0, 8); render(); },
    });

    root.append(stack(
      field('Text or URL', input),
      el('div', { class: 'toolbar' },
        button('Load example', () => { input.value = SAMPLE; render(); }),
        openTextButton((content) => { input.value = content; render(); }, { accept: '.txt,text/*' }),
        button('Clear', () => { input.value = ''; render(); input.focus(); })),
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Options'),
        segmented('qr-ec', [['L', 'Low (7%)'], ['M', 'Medium (15%)'], ['Q', 'Quartile (25%)'], ['H', 'High (30%)']], state.ec, (v) => {
          state.ec = v;
          render();
        }, { label: 'Error correction' }),
        sizeSlider,
        quietSlider,
        el('div', { class: 'grid-2' }, field('Code color', fgInput.el), field('Background color', bgInput.el))),
      status,
      warnSlot,
      qrBox,
      el('div', { class: 'toolbar' }, pngBtn, svgBtn),
    ));

    if (ctx.text) input.value = ctx.text;
    else if (ctx.files.length) ctx.files[0].text().then((content) => { input.value = content; render(); });

    status.textContent = 'Loading QR code generator…';
    loadScript('assets/vendor/qrcode.js').then(() => {
      ready = true;
      if (!input.value && !ctx.text && !ctx.files.length) input.value = SAMPLE;
      render();
    }).catch((err) => {
      status.textContent = err.message;
      status.className = 'tool-status is-error';
    });
  },
};
