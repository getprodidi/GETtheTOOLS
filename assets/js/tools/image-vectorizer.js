import { el } from '../lib/dom.js';
import { go, href } from '../app/nav.js';
import { state } from '../app/state.js';
import { loadImage } from '../lib/imaging.js';
import { traceImageToSvg } from '../lib/vectorizer.js';
import {
  button, checkbox, colorInput, copyWithToast, downloadText, field, pickFiles, select, slider, stats, toast,
} from '../ui.js';

function createSampleLogoCanvas(kind = 'emblem') {
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 240;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 240, 240);

  if (kind === 'color') {
    g.fillStyle = '#0f172a';
    g.beginPath(); g.arc(120, 120, 92, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#38bdf8';
    g.beginPath(); g.moveTo(120, 44); g.lineTo(186, 158); g.lineTo(54, 158); g.closePath(); g.fill();
    g.fillStyle = '#f59e0b';
    g.beginPath(); g.arc(120, 134, 24, 0, Math.PI * 2); g.fill();
    return c;
  }

  // Monochrome geometric badge mark
  g.fillStyle = '#0b0b0e';
  g.beginPath(); g.roundRect(24, 24, 192, 192, 42); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(120, 120, 56, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#0b0b0e';
  g.beginPath(); g.moveTo(120, 74); g.lineTo(156, 138); g.lineTo(84, 138); g.closePath(); g.fill();
  return c;
}

export default {
  mount(root, ctx = {}) {
    let src = { drawable: createSampleLogoCanvas('emblem'), width: 240, height: 240, name: 'sample-emblem.png' };
    let mode = 'mono'; // 'mono' | 'color'
    let threshold = 140;
    let invert = false;
    let colors = 4;
    let simplify = 1.0;
    let smooth = 1;
    let minArea = 6;
    let monoColor = '#111115';
    let ignoreLightBg = true;
    let lastSvg = '';

    const statusEl = el('div', { class: 'tool-status' }, 'Drop any PNG/JPG logo or sketch to trace clean editable SVG paths locally.');
    const metricsEl = el('div');
    const rasterCanvas = el('canvas', { class: 'vec-preview-canvas', 'aria-label': 'Raster input preview' });
    const svgBox = el('div', { class: 'vec-svg-stage', 'aria-label': 'Traced SVG vector output' });
    const svgCodeOut = el('pre', { class: 'output', style: 'max-height:10rem;' });

    function traceNow() {
      // Cap tracing working resolution at 360px on long edge so interactive sliders stay instantaneous.
      const maxDim = 360;
      const scale = Math.min(1, maxDim / Math.max(src.width, src.height));
      const w = Math.max(8, Math.round(src.width * scale));
      const h = Math.max(8, Math.round(src.height * scale));
      rasterCanvas.width = w;
      rasterCanvas.height = h;
      const g = rasterCanvas.getContext('2d', { willReadFrequently: true });
      g.clearRect(0, 0, w, h);
      g.drawImage(src.drawable, 0, 0, w, h);
      const rgba = g.getImageData(0, 0, w, h).data;

      const res = traceImageToSvg(rgba, w, h, {
        mode, threshold, invert, colors, simplify, smooth, minArea, monoColor, ignoreLightBg,
      });
      lastSvg = res.svg;
      svgBox.innerHTML = res.svg;
      svgCodeOut.textContent = res.svg;
      metricsEl.replaceChildren(stats([
        ['Trace size', `${w} x ${h}`],
        ['SVG layers', String(res.layers)],
        ['Path vertices', res.nodes.toLocaleString()],
        ['SVG bytes', `${res.svg.length.toLocaleString()} B`],
      ]));
    }

    async function loadFile(file) {
      if (!file) return;
      const loaded = await loadImage(file);
      src.close?.();
      src = { drawable: loaded.source, width: loaded.width, height: loaded.height, name: file.name, close: loaded.close };
      traceNow();
      statusEl.textContent = `Traced ${file.name} (${loaded.width}x${loaded.height}) into SVG.`;
      statusEl.className = 'tool-status is-ok';
    }

    const colorPick = colorInput(monoColor, ({ valid, text }) => {
      if (valid) { monoColor = text; if (mode === 'mono') traceNow(); }
    });

    const topBar = el('div', { class: 'studio__bar' },
      button('Open image', async () => {
        const [f] = await pickFiles({ accept: 'image/*' });
        if (f) loadFile(f);
      }, { variant: 'primary', size: 'sm', icon: 'upload' }),
      button('Sample mono', () => {
        src.close?.();
        src = { drawable: createSampleLogoCanvas('emblem'), width: 240, height: 240, name: 'sample-emblem.png' };
        mode = 'mono'; modeSel.value = 'mono';
        traceNow();
      }, { size: 'sm' }),
      button('Sample color', () => {
        src.close?.();
        src = { drawable: createSampleLogoCanvas('color'), width: 240, height: 240, name: 'sample-color.png' };
        mode = 'color'; modeSel.value = 'color';
        traceNow();
      }, { size: 'sm' }),
      button('Copy SVG', () => copyWithToast(lastSvg), { size: 'sm', icon: 'copy' }),
      button('Download .svg', () => {
        downloadText(lastSvg, `${src.name.replace(/\.[^.]+$/, '')}-traced.svg`, 'image/svg+xml;charset=utf-8');
        toast('Downloaded SVG vector');
      }, { size: 'sm', icon: 'download' }),
      button('Edit in SVG Studio', () => {
        state.setText(lastSvg);
        go(href('tools/svg-studio/'));
      }, { size: 'sm', icon: 'arrowRight' }),
    );

    const modeSel = select([['mono', 'Monochrome Silhouette'], ['color', 'Multi-Color Posterize']], mode, (v) => { mode = v; traceNow(); }, { 'aria-label': 'Tracing mode' });

    const sidebar = el('div', { class: 'gmath-sidebar' },
      el('div', { class: 'gmath-sec' },
        el('h2', { class: 'gmath-h' }, 'Trace Mode'),
        field('Algorithm', modeSel),
        slider({ label: 'Threshold (mono)', min: 20, max: 235, step: 2, value: threshold, onInput: (v) => { threshold = v; traceNow(); } }),
        slider({ label: 'Palette colors', min: 2, max: 10, step: 1, value: colors, onInput: (v) => { colors = v; traceNow(); } }),
        field('Mono SVG fill', colorPick),
        checkbox('Invert dark/light threshold', invert, (v) => { invert = v; traceNow(); }),
        checkbox('Drop white/light backdrop (color mode)', ignoreLightBg, (v) => { ignoreLightBg = v; traceNow(); }),
      ),
      el('div', { class: 'gmath-sec' },
        el('h2', { class: 'gmath-h' }, 'Curve Optimization'),
        slider({ label: 'Path simplify', min: 0, max: 4, step: 0.2, value: simplify, format: (v) => `${Number(v).toFixed(1)}px`, onInput: (v) => { simplify = v; traceNow(); } }),
        slider({ label: 'Corner smoothing', min: 0, max: 3, step: 1, value: smooth, onInput: (v) => { smooth = v; traceNow(); } }),
        slider({ label: 'Min speckle area', min: 1, max: 40, step: 1, value: minArea, format: (v) => `${v}px²`, onInput: (v) => { minArea = v; traceNow(); } }),
      ),
    );

    const compareStage = el('div', { class: 'stack', style: 'padding:14px;gap:12px;' },
      el('div', { class: 'grid-2' },
        el('div', { class: 'idp-card' },
          el('div', { class: 'latex-preview-head' }, el('span', { class: 'latex-editor__file' }, 'Source Raster')),
          el('div', { class: 'preview-stage preview-stage--checker' }, rasterCanvas),
        ),
        el('div', { class: 'idp-card' },
          el('div', { class: 'latex-preview-head' }, el('span', { class: 'latex-editor__file' }, 'Traced SVG Vector')),
          svgBox,
        ),
      ),
      svgCodeOut,
    );

    const shell = el('div', { class: 'studio' }, topBar, el('div', { class: 'gmath-grid' }, sidebar, compareStage));
    root.replaceChildren(el('div', { class: 'stack' }, shell, metricsEl, statusEl));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
    else traceNow();

    return () => { src.close?.(); };
  },
};
