import { openSendFilesDialog } from '../app/chain.js';
import { formatHex, parseColor } from '../lib/color.js';
import { el } from '../lib/dom.js';
import { clamp, escapeHtml as esc } from '../lib/format.js';
import { FORMATS, encodeCanvas, makeCanvas, supportsWebp } from '../lib/imaging.js';
import { busy, button, codeBlock, colorInput, download, field, notice, numberInput, segmented, select, slider, stack } from '../ui.js';

const PRESETS = [
  ['Monochrome slate', '#171717', '#404040', '#0a0a0a'],
  ['Ember dusk', '#7c2d12', '#c2410c', '#1c1917'],
  ['Ocean deep', '#0f172a', '#0284c7', '#1e293b'],
  ['Paper mist', '#f5f5f5', '#d4d4d4', '#fafafa'],
];

const SIZES = [
  ['1920x1080', 'Desktop HD (1920 × 1080)', 1920, 1080],
  ['2560x1440', 'QHD (2560 × 1440)', 2560, 1440],
  ['1200x630', 'Social OG (1200 × 630)', 1200, 630],
  ['1080x1920', 'Phone (1080 × 1920)', 1080, 1920],
  ['custom', 'Custom dimensions', 0, 0],
];

export default {
  mount(root) {
    const state = {
      kind: 'mesh',
      width: 1920,
      height: 1080,
      c1: '#171717',
      c2: '#404040',
      c3: '#0a0a0a',
      angle: 135,
      grain: 12,
      pattern: 'none',
      patternAlpha: 14,
      format: 'png',
    };

    const previewCanvas = el('canvas', { style: { maxWidth: '100%', maxHeight: '360px', borderRadius: 'var(--r-s)', border: '1px solid var(--line-strong)' }, 'aria-label': 'Wallpaper preview' });
    const warnSlot = el('div');
    const cssOut = codeBlock('');

    const wIn = numberInput(state.width, { min: 160, max: 4096, step: 10, onInput: onDimInput });
    const hIn = numberInput(state.height, { min: 160, max: 4096, step: 10, onInput: onDimInput });
    const sizeSel = select(SIZES.map(([id, label]) => [id, label]), '1920x1080', (id) => {
      const hit = SIZES.find(([k]) => k === id);
      if (hit && hit[2]) {
        state.width = hit[2];
        state.height = hit[3];
        wIn.value = String(hit[2]);
        hIn.value = String(hit[3]);
      }
      render();
    });

    function onDimInput() {
      sizeSel.value = 'custom';
      state.width = clamp(Math.round(Number(wIn.value) || 1920), 160, 4096);
      state.height = clamp(Math.round(Number(hIn.value) || 1080), 160, 4096);
      render();
    }

    const pick1 = colorInput(state.c1, ({ color, valid }) => { if (valid && color) { state.c1 = formatHex({ ...color, a: 1 }); render(); } });
    const pick2 = colorInput(state.c2, ({ color, valid }) => { if (valid && color) { state.c2 = formatHex({ ...color, a: 1 }); render(); } });
    const pick3 = colorInput(state.c3, ({ color, valid }) => { if (valid && color) { state.c3 = formatHex({ ...color, a: 1 }); render(); } });

    const angleSlider = slider({ label: 'Gradient angle', min: 0, max: 360, step: 5, value: state.angle, format: (v) => `${v}°`, onInput: (v) => { state.angle = v; render(); } });
    const grainSlider = slider({ label: 'Film grain', min: 0, max: 40, step: 2, value: state.grain, format: (v) => `${v}%`, onInput: (v) => { state.grain = v; render(); } });
    const patSel = select([['none', 'None'], ['dots', 'Dots'], ['grid', 'Hairline grid'], ['hatch', 'Diagonal hatch']], state.pattern, (v) => {
      state.pattern = v;
      patSlider.hidden = v === 'none';
      render();
    });
    const patSlider = slider({ label: 'Pattern opacity', min: 4, max: 45, step: 2, value: state.patternAlpha, format: (v) => `${v}%`, onInput: (v) => { state.patternAlpha = v; render(); } });
    patSlider.hidden = true;

    const kindSeg = segmented('bg-kind', [['mesh', 'Mesh'], ['linear', 'Linear'], ['radial', 'Radial']], state.kind, (v) => {
      state.kind = v;
      angleSlider.hidden = v !== 'linear';
      render();
    }, { label: 'Gradient style' });
    angleSlider.hidden = true;

    const fmtSel = select([['png', 'PNG'], ['jpeg', 'JPEG'], ...(supportsWebp() ? [['webp', 'WebP']] : [])], state.format, (v) => { state.format = v; });
    const saveBtn = button('Download wallpaper', saveWallpaper, { variant: 'primary', icon: 'download' });
    const sendBtn = button('Send to tool', sendWallpaper, { icon: 'arrowRight' });

    function paintBackground(target, outW, outH) {
      target.width = outW;
      target.height = outH;
      const ctx2d = target.getContext('2d');

      if (state.kind === 'linear') {
        const rad = ((state.angle - 90) * Math.PI) / 180;
        const dx = Math.cos(rad) * outW * 0.6;
        const dy = Math.sin(rad) * outH * 0.6;
        const g = ctx2d.createLinearGradient(outW / 2 - dx, outH / 2 - dy, outW / 2 + dx, outH / 2 + dy);
        g.addColorStop(0, state.c1);
        g.addColorStop(0.52, state.c2);
        g.addColorStop(1, state.c3);
        ctx2d.fillStyle = g;
        ctx2d.fillRect(0, 0, outW, outH);
      } else if (state.kind === 'radial') {
        const g = ctx2d.createRadialGradient(outW * 0.35, outH * 0.3, outW * 0.04, outW * 0.5, outH * 0.5, Math.max(outW, outH) * 0.78);
        g.addColorStop(0, state.c2);
        g.addColorStop(0.55, state.c1);
        g.addColorStop(1, state.c3);
        ctx2d.fillStyle = g;
        ctx2d.fillRect(0, 0, outW, outH);
      } else {
        ctx2d.fillStyle = state.c3;
        ctx2d.fillRect(0, 0, outW, outH);
        const blobs = [
          [0.2, 0.25, 0.7, state.c1],
          [0.82, 0.28, 0.68, state.c2],
          [0.52, 0.85, 0.72, state.c1],
        ];
        for (const [xf, yf, rf, hex] of blobs) {
          const parsed = parseColor(hex) || { r: 64, g: 64, b: 64 };
          const rad = Math.max(outW, outH) * rf;
          const g = ctx2d.createRadialGradient(outW * xf, outH * yf, 0, outW * xf, outH * yf, rad);
          g.addColorStop(0, `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, 0.92)`);
          g.addColorStop(1, `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, 0)`);
          ctx2d.fillStyle = g;
          ctx2d.fillRect(0, 0, outW, outH);
        }
      }

      if (state.pattern !== 'none') {
        const ref = parseColor(state.c3) || { r: 10, g: 10, b: 10 };
        const luma = 0.2126 * ref.r + 0.7152 * ref.g + 0.0722 * ref.b;
        const stroke = luma > 140 ? `rgba(10,10,10,${state.patternAlpha / 100})` : `rgba(250,250,250,${state.patternAlpha / 100})`;
        const step = Math.max(16, Math.round(Math.min(outW, outH) / 36));
        ctx2d.strokeStyle = stroke;
        ctx2d.fillStyle = stroke;
        ctx2d.lineWidth = Math.max(1, step / 24);
        if (state.pattern === 'dots') {
          const r = Math.max(1, step / 12);
          for (let y = step / 2; y < outH; y += step) {
            for (let x = step / 2; x < outW; x += step) {
              ctx2d.beginPath();
              ctx2d.arc(x, y, r, 0, Math.PI * 2);
              ctx2d.fill();
            }
          }
        } else if (state.pattern === 'grid') {
          ctx2d.beginPath();
          for (let x = 0; x < outW; x += step) { ctx2d.moveTo(x, 0); ctx2d.lineTo(x, outH); }
          for (let y = 0; y < outH; y += step) { ctx2d.moveTo(0, y); ctx2d.lineTo(outW, y); }
          ctx2d.stroke();
        } else if (state.pattern === 'hatch') {
          ctx2d.beginPath();
          for (let x = -outH; x < outW + outH; x += step) {
            ctx2d.moveTo(x, 0);
            ctx2d.lineTo(x + outH, outH);
          }
          ctx2d.stroke();
        }
      }

      if (state.grain > 0) {
        const img = ctx2d.getImageData(0, 0, outW, outH);
        const data = img.data;
        const amp = state.grain * 1.4;
        // Deterministic PRNG keeps previews steady when only format changes.
        let seed = 1337;
        for (let i = 0; i < data.length; i += 4) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const delta = ((seed >>> 24) / 255 - 0.5) * amp;
          data[i] = clamp(data[i] + delta, 0, 255);
          data[i + 1] = clamp(data[i + 1] + delta, 0, 255);
          data[i + 2] = clamp(data[i + 2] + delta, 0, 255);
        }
        ctx2d.putImageData(img, 0, 0);
      }
    }

    function buildCss() {
      const layers = [];
      if (state.pattern === 'dots') {
        layers.push(`radial-gradient(rgba(255,255,255,${(state.patternAlpha / 100).toFixed(2)}) 1px, transparent 1.4px)`);
      } else if (state.pattern === 'grid') {
        layers.push(`linear-gradient(to right, rgba(255,255,255,${(state.patternAlpha / 100).toFixed(2)}) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,${(state.patternAlpha / 100).toFixed(2)}) 1px, transparent 1px)`);
      } else if (state.pattern === 'hatch') {
        layers.push(`repeating-linear-gradient(135deg, transparent 0 12px, rgba(255,255,255,${(state.patternAlpha / 100).toFixed(2)}) 12px 13px)`);
      }

      if (state.kind === 'linear') {
        layers.push(`linear-gradient(${state.angle}deg, ${state.c1}, ${state.c2}, ${state.c3})`);
      } else if (state.kind === 'radial') {
        layers.push(`radial-gradient(circle at 35% 30%, ${state.c2}, ${state.c1} 55%, ${state.c3})`);
      } else {
        layers.push(
          `radial-gradient(at 20% 25%, ${state.c1} 0px, transparent 65%)`,
          `radial-gradient(at 82% 28%, ${state.c2} 0px, transparent 65%)`,
          `radial-gradient(at 52% 85%, ${state.c1} 0px, transparent 65%)`,
        );
      }

      const bgColor = state.c3;
      const lines = [
        '.wallpaper {',
        `  background-color: ${bgColor};`,
        `  background-image: ${layers.join(', ')};`,
      ];
      if (state.pattern === 'dots' || state.pattern === 'grid') lines.push('  background-size: 24px 24px;');
      if (state.grain > 0) {
        const svg = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2"/></filter><rect width="120" height="120" filter="url(#n)" opacity="${(state.grain / 100).toFixed(2)}"/></svg>`);
        lines.push(`  /* Optional SVG grain overlay: url("data:image/svg+xml;utf8,${svg}") */`);
      }
      lines.push('}');
      return lines.join('\n');
    }

    function render() {
      warnSlot.replaceChildren();
      if (state.width * state.height > 8300000) {
        warnSlot.replaceChildren(notice('Large export sizes above 8 megapixels use significant memory on mobile browsers.', 'warn'));
      }
      const scale = Math.min(720 / state.width, 405 / state.height, 1);
      paintBackground(previewCanvas, Math.max(120, Math.round(state.width * scale)), Math.max(90, Math.round(state.height * scale)));
      cssOut.pre.textContent = buildCss();
    }

    async function renderFullBlob() {
      const full = makeCanvas(state.width, state.height);
      paintBackground(full, state.width, state.height);
      const blob = await encodeCanvas(full, { format: state.format, quality: 0.92 });
      const ext = FORMATS[state.format]?.ext || 'png';
      return { blob, name: `wallpaper-${state.width}x${state.height}.${ext}` };
    }

    async function saveWallpaper() {
      await busy(saveBtn, async () => {
        const { blob, name } = await renderFullBlob();
        download(blob, name);
      });
    }

    async function sendWallpaper() {
      await busy(sendBtn, async () => {
        const { blob, name } = await renderFullBlob();
        openSendFilesDialog([new File([blob], name, { type: blob.type })]);
      });
    }

    const presetRow = el('div', { class: 'chips' }, PRESETS.map(([name, c1, c2, c3]) => (
      button(esc(name), () => {
        state.c1 = c1; state.c2 = c2; state.c3 = c3;
        pick1.set(c1); pick2.set(c2); pick3.set(c3);
        render();
      }, { size: 'sm', class: 'chip' })
    )));

    root.append(stack(
      el('div', { class: 'preview-stage' }, previewCanvas),
      el('div', { class: 'options' },
        kindSeg,
        el('div', { class: 'grid-3' },
          field('Primary color', pick1.el),
          field('Secondary color', pick2.el),
          field('Base color', pick3.el)),
        el('div', { class: 'chips' }, presetRow),
        angleSlider,
        el('div', { class: 'grid-2' },
          field('Pattern layer', patSel),
          grainSlider),
        patSlider,
        el('div', { class: 'grid-3' },
          field('Preset size', sizeSel),
          field('Width (px)', wIn),
          field('Height (px)', hIn))),
      warnSlot,
      el('div', { class: 'toolbar' }, field('Format', fmtSel), saveBtn, sendBtn),
      field('Matching CSS layers', cssOut.el),
    ));
    render();
  },
};
